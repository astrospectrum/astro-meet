import { IceServer, iceServers, useSfu } from './media';
import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PublicUser } from '../auth/auth.service';
import { BroadcastListItem, LiveRoomWithHost, RoomsRepo } from './rooms.repo';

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
  callHostKey?: string;
  signalingToken: string;
  host: boolean;
  sfu: boolean;
  iceServers: IceServer[];
}

interface SignalingClaims {
  room: string;
  identity: string;
  name: string;
  canPublish: boolean;
  exp: number;
  sfu: boolean;
  host: boolean;
  callCreator?: boolean;
  type: PublicRoom['type'];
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
    this.scheduleExpiry(room.code);
    const callHostKey = this.callHostKey(room);
    const details = await this.connectionDetails({ ...room, host_name: user.name }, user, callHostKey);
    return { ...details, callHostKey };
  }

  async createBroadcast(user: PublicUser, rawTitle: unknown): Promise<JoinRoomResult> {
    const title = this.sanitizeTitle(rawTitle);
    const room = await this.createWithRetry(title, 'broadcast', user.id);
    return this.connectionDetails({ ...room, host_name: user.name }, user);
  }

  async listBroadcasts(
    limitParam?: string,
    offsetParam?: string,
  ): Promise<{ broadcasts: BroadcastListItem[] }> {
    const parsedLimit = limitParam !== undefined ? Number(limitParam) : 20;
    const limit = Number.isFinite(parsedLimit) ? Math.min(50, Math.max(1, Math.trunc(parsedLimit))) : 20;

    const parsedOffset = offsetParam !== undefined ? Number(offsetParam) : 0;
    const offset = Number.isFinite(parsedOffset) ? Math.max(0, Math.trunc(parsedOffset)) : 0;

    const broadcasts = await this.roomsRepo.listLiveBroadcasts(limit, offset);
    return { broadcasts };
  }

  async joinRoom(codeParam: string, user?: PublicUser, callHostKey?: unknown): Promise<JoinRoomResult> {
    const code = this.validateCode(codeParam);
    const room = await this.roomsRepo.findLiveByCode(code);
    if (!room) {
      throw new NotFoundException('Room not found or has ended');
    }

    if (room.type === 'call' && !user) {
      throw new UnauthorizedException('Sign in required to join this call');
    }

    return this.connectionDetails(room, user, callHostKey);
  }

  // Only the create response gives the caller this proof. A shared login or
  // an invite link alone must never grant another tab call moderation rights.
  private callHostKey(room: Pick<LiveRoomWithHost, 'id' | 'code' | 'host_id'>): string {
    return crypto.createHmac('sha256', this.signalingSecret)
      .update(JSON.stringify(['call-host-v1', room.id, room.code, room.host_id]))
      .digest('base64url');
  }

  private isHost(room: LiveRoomWithHost, user?: PublicUser, key?: unknown): boolean {
    if (!user || user.id !== room.host_id) return false;
    if (room.type === 'broadcast') return true;
    if (typeof key !== 'string') return false;
    const expected = Buffer.from(this.callHostKey(room));
    return Buffer.byteLength(key) === expected.length && crypto.timingSafeEqual(Buffer.from(key), expected);
  }

  // Create and join must agree on the role and media mode in both the
  // browser response and the signed claims checked by the signaling server.
  private async connectionDetails(room: LiveRoomWithHost, user?: PublicUser, callHostKey?: unknown): Promise<JoinRoomResult> {
    const host = this.isHost(room, user, callHostKey);
    const sfu = useSfu(room.type);
    const signalingToken = this.issueSignalingToken({
      room: room.code,
      type: room.type,
      identity: user?.id ?? `guest-${crypto.randomBytes(8).toString('hex')}`,
      name: user?.name ?? 'Guest',
      host,
      callCreator: room.type === 'call' && host,
      canPublish: room.type === 'call' || host,
      sfu,
      exp: Date.now() + 2 * 60 * 60 * 1000,
    });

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
      host,
      sfu,
      iceServers: await iceServers(),
    };
  }

  async endRoom(codeParam: string, user: PublicUser, callHostKey?: unknown): Promise<{ ok: boolean }> {
    const code = this.validateCode(codeParam);
    const room = await this.roomsRepo.findLiveByCode(code);
    if (!room) {
      throw new NotFoundException('Room not found or has ended');
    }
    if (!this.isHost(room, user, callHostKey)) {
      throw new ForbiddenException('Only the host can end this room');
    }

    await this.roomsRepo.endRoomByCode(code);
    return { ok: true };
  }

  private async createWithRetry(title: string | null, type: 'call' | 'broadcast', hostId: string) {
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
    const group = () =>
      Array.from({ length: 4 }, () => ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)]).join(
        '',
      );
    return `${group()}-${group()}`;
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

  private scheduleExpiry(code: string) {
    // The SQL deadline also blocks joins if a serverless timer never runs.
    setTimeout(() => {
      void this.roomsRepo.expireCall(code).catch(() => console.warn('Could not finalize call expiry'));
    }, 30_000).unref();
  }

  async presence(code: string, id: string, joined: boolean) {
    const changed = await this.roomsRepo.presence(code, id, joined);
    if (changed && !joined) this.scheduleExpiry(code);
    return changed;
  }

  renewBroadcast(code: string) {
    return this.roomsRepo.renewBroadcast(this.validateCode(code));
  }

  async signedPresence(
    code: string,
    body: { id: string; joined: boolean | 'broadcast'; time: number; signature: string },
  ) {
    if (
      !body ||
      typeof body.id !== 'string' ||
      !/^[\w-]{1,64}$/.test(body.id) ||
      (typeof body.joined !== 'boolean' && body.joined !== 'broadcast') ||
      !Number.isSafeInteger(body.time) ||
      Math.abs(Date.now() - body.time) > 30_000 ||
      typeof body.signature !== 'string'
    ) {
      throw new UnauthorizedException();
    }
    const expected = crypto
      .createHmac('sha256', this.signalingSecret)
      .update(`presence:${code}:${body.id}:${body.joined}:${body.time}`)
      .digest();
    const received = Buffer.from(body.signature, 'base64url');
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
      throw new UnauthorizedException();
    }
    if (body.joined === 'broadcast') return { changed: await this.renewBroadcast(code) };
    return { changed: await this.presence(this.validateCode(code), body.id, body.joined) };
  }

  async isLive(code: string) {
    return !!(await this.roomsRepo.findLiveByCode(this.validateCode(code)));
  }

  private issueSignalingToken(payload: SignalingClaims): string {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto.createHmac('sha256', this.signalingSecret).update(encoded).digest('base64url');
    return `${encoded}.${signature}`;
  }
}
