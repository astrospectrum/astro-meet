import * as crypto from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { UserRecord } from '../db/db';
import { UsersRepo } from '../users/users.repo';
import { AuthRepo } from './auth.repo';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly googleClientId: string;
  private readonly oauthClient: OAuth2Client;

  constructor(
    private readonly usersRepo: UsersRepo,
    private readonly authRepo: AuthRepo,
  ) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      throw new Error('GOOGLE_CLIENT_ID environment variable is required');
    }
    this.googleClientId = clientId;
    this.oauthClient = new OAuth2Client(clientId);
  }

  async verifyGoogleAndCreateSession(idToken: unknown): Promise<{
    user: PublicUser;
    rawToken: string;
    expiresAt: Date;
  }> {
    if (typeof idToken !== 'string' || !idToken.trim()) {
      throw new BadRequestException('idToken is required');
    }

    let payload;
    try {
      const ticket = await this.oauthClient.verifyIdToken({
        idToken: idToken.trim(),
        audience: this.googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Invalid Google ID token');
    }

    if (!payload?.sub || !payload.email || payload.email_verified === false) {
      throw new UnauthorizedException('Google account verification failed');
    }

    const userRecord = await this.usersRepo.upsertGoogleUser({
      google_id: payload.sub,
      email: payload.email,
      name: payload.name?.trim() || payload.email,
      avatar_url: payload.picture ?? null,
    });

    await this.authRepo.pruneExpiredForUser(userRecord.id);

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await this.authRepo.createSession({
      user_id: userRecord.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

    return {
      user: this.toPublicUser(userRecord),
      rawToken,
      expiresAt,
    };
  }

  async getUserBySessionToken(rawToken: unknown): Promise<PublicUser | null> {
    if (typeof rawToken !== 'string' || !rawToken) {
      return null;
    }
    const tokenHash = this.hashToken(rawToken);
    const userRecord = await this.authRepo.findUserByValidTokenHash(tokenHash);
    return userRecord ? this.toPublicUser(userRecord) : null;
  }

  async logout(rawToken: unknown): Promise<void> {
    if (typeof rawToken !== 'string' || !rawToken) {
      return;
    }
    await this.authRepo.deleteByTokenHash(this.hashToken(rawToken));
  }

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  private toPublicUser(user: UserRecord): PublicUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatar_url,
    };
  }
}
