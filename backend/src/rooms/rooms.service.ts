import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PublicUser } from '../auth/auth.service';
import { BroadcastListItem, RoomsRepo } from './rooms.repo';

export interface PublicRoom {
  code: string;
  title: string | null;
  type: 'call' | 'broadcast';
  hostId: string;
  hostName: string;
  isLive: boolean;
  createdAt: Date;
}

export interface JoinRoomResult {
  room: PublicRoom;
  signalingToken: string;
  iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
}

export interface SignalingClaims {
  room: string;
  identity: string;
  name: string;
  canPublish: boolean;
  exp: number;
}

const ROOM_CODE_REGEX = /^[a-z0-9]{4}-[a-z0-9]{4}$/;
const ROOM_CODE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

@Injectable()
export class RoomsService {
  private readonly signalingSecret: string;

  constructor(private readonly roomsRepo: RoomsRepo) {
    this.signalingSecret = process.env.SIGNALING_SECRET ?? '';
    if (this.signalingSecret.length < 32) {
      throw new Error('SIGNALING_SECRET must be at least 32 characters');
    }
  }

  async createCall(user: PublicUser): Promise<JoinRoomResult> {
    const room = await this.createWithRetry(null, 'call', user.id);
    const signalingToken = this.issueSignalingToken(room.code, user.id, user.name, true);
    return {
      room: {
        code: room.code,
        title: room.title,
        type: room.type,
        hostId: room.host_id,
        hostName: user.name,
        isLive: room.is_live,
        createdAt: room.created_at,
      },
      signalingToken,
      iceServers: this.iceServers(),
    };
  }

  async createBroadcast(
    user: PublicUser,
    rawTitle: unknown,
  ): Promise<JoinRoomResult> {
    const title = this.sanitizeTitle(rawTitle);
    const room = await this.createWithRetry(title, 'broadcast', user.id);
    const signalingToken = this.issueSignalingToken(room.code, user.id, user.name, true);
    return {
      room: {
        code: room.code,
        title: room.title,
        type: room.type,
        hostId: room.host_id,
        hostName: user.name,
        isLive: room.is_live,
        createdAt: room.created_at,
      },
      signalingToken,
      iceServers: this.iceServers(),
    };
  }

  async listBroadcasts(
    limitParam?: string,
    offsetParam?: string,
  ): Promise<{ broadcasts: BroadcastListItem[] }> {
    const parsedLimit = limitParam !== undefined ? Number(limitParam) : 20;
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(50, Math.max(1, Math.trunc(parsedLimit)))
      : 20;

    const parsedOffset = offsetParam !== undefined ? Number(offsetParam) : 0;
    const offset = Number.isFinite(parsedOffset)
      ? Math.max(0, Math.trunc(parsedOffset))
      : 0;

    const broadcasts = await this.roomsRepo.listLiveBroadcasts(limit, offset);
    return { broadcasts };
  }

  async joinRoom(codeParam: string, user?: PublicUser): Promise<JoinRoomResult> {
    const code = this.validateCode(codeParam);
    const room = await this.roomsRepo.findLiveByCode(code);
    if (!room) {
      throw new NotFoundException('Room not found or has ended');
    }

    if (room.type === 'call' && !user) {
      throw new UnauthorizedException('Sign in required to join this call');
    }

    const canPublish =
      room.type === 'call' ? true : user?.id === room.host_id;
    const identity = user
      ? user.id
      : `guest-${crypto.randomBytes(8).toString('hex')}`;
    const displayName = user ? user.name : 'Guest';

    const signalingToken = this.issueSignalingToken(
      room.code,
      identity,
      displayName,
      canPublish,
    );

    return {
      room: {
        code: room.code,
        title: room.title,
        type: room.type,
        hostId: room.host_id,
        hostName: room.host_name,
        isLive: room.is_live,
        createdAt: room.created_at,
      },
      signalingToken,
      iceServers: this.iceServers(),
    };
  }

  async endRoom(codeParam: string, user: PublicUser): Promise<{ ok: boolean }> {
    const code = this.validateCode(codeParam);
    const room = await this.roomsRepo.findLiveByCode(code);
    if (!room) {
      throw new NotFoundException('Room not found or has ended');
    }
    if (room.host_id !== user.id) {
      throw new ForbiddenException('Only the host can end this room');
    }

    await this.roomsRepo.endRoomByCode(code);
    return { ok: true };
  }

  private async createWithRetry(
    title: string | null,
    type: 'call' | 'broadcast',
    hostId: string,
  ) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = this.generateRoomCode();
      try {
        return await this.roomsRepo.createRoom({
          code,
          title,
          type,
          host_id: hostId,
        });
      } catch (err: unknown) {
        const pgCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? (err as { code?: unknown }).code
            : undefined;
        if (pgCode !== '23505' || attempt === 2) {
          throw err;
        }
      }
    }
    throw new Error('Failed to generate unique room code');
  }

  private generateRoomCode(): string {
    const chars: string[] = [];
    while (chars.length < 8) {
      const bytes = crypto.randomBytes(16);
      for (const byte of bytes) {
        if (byte < 252) {
          chars.push(ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length]);
          if (chars.length === 8) {
            break;
          }
        }
      }
    }
    return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
  }

  private validateCode(code: string): string {
    const normalized = typeof code === 'string' ? code.trim().toLowerCase() : '';
    if (!ROOM_CODE_REGEX.test(normalized)) {
      throw new BadRequestException('Invalid room code format');
    }
    return normalized;
  }

  private sanitizeTitle(title: unknown): string | null {
    if (title === undefined || title === null) {
      return null;
    }
    if (typeof title !== 'string') {
      throw new BadRequestException('Title must be a string');
    }
    const trimmed = title.trim().slice(0, 80);
    return trimmed.length > 0 ? trimmed : null;
  }

  validateSignalingToken(token: unknown): SignalingClaims | null {
    if (typeof token !== 'string') return null;
    const [encoded, signature] = token.split('.');
    if (!encoded || !signature) return null;
    const expected = crypto.createHmac('sha256', this.signalingSecret).update(encoded).digest('base64url');
    if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    try {
      const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignalingClaims;
      if (!ROOM_CODE_REGEX.test(claims.room) || !claims.identity || !claims.name || !Number.isFinite(claims.exp) || claims.exp < Date.now()) return null;
      return claims;
    } catch {
      return null;
    }
  }

  private issueSignalingToken(
    roomCode: string,
    identity: string,
    name: string,
    canPublish: boolean,
  ): string {
    const payload: SignalingClaims = { room: roomCode, identity, name, canPublish, exp: Date.now() + 2 * 60 * 60 * 1000 };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto.createHmac('sha256', this.signalingSecret).update(encoded).digest('base64url');
    return `${encoded}.${signature}`;
  }

  private iceServers(): Array<{ urls: string | string[]; username?: string; credential?: string }> {
    const configured = process.env.ICE_SERVERS_JSON;
    if (!configured) return [{ urls: 'stun:stun.l.google.com:19302' }];
    try {
      const parsed = JSON.parse(configured) as unknown;
      if (!Array.isArray(parsed) || parsed.some((item) => !item || typeof item !== 'object' || !('urls' in item))) {
        throw new Error('invalid');
      }
      return parsed as Array<{ urls: string | string[]; username?: string; credential?: string }>;
    } catch {
      throw new Error('ICE_SERVERS_JSON must be a JSON array of STUN/TURN server definitions');
    }
  }
}
