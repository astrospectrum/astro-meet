import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AccessToken,
  RoomServiceClient,
  WebhookReceiver,
} from 'livekit-server-sdk';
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
  token: string;
  livekitUrl: string;
}

const ROOM_CODE_REGEX = /^[a-z0-9]{4}-[a-z0-9]{4}$/;
const ROOM_CODE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

@Injectable()
export class RoomsService {
  private readonly livekitUrl: string;
  private readonly livekitApiKey: string;
  private readonly livekitApiSecret: string;
  private readonly webhookReceiver: WebhookReceiver;
  private readonly roomServiceClient: RoomServiceClient;

  constructor(private readonly roomsRepo: RoomsRepo) {
    const url = process.env.LIVEKIT_URL;
    const key = process.env.LIVEKIT_API_KEY;
    const secret = process.env.LIVEKIT_API_SECRET;
    if (!url || !key || !secret) {
      throw new Error(
        'LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET environment variables are required',
      );
    }
    this.livekitUrl = url;
    this.livekitApiKey = key;
    this.livekitApiSecret = secret;
    this.webhookReceiver = new WebhookReceiver(key, secret);
    const httpUrl = url.replace(/^ws(s?):\/\//i, 'http$1://');
    this.roomServiceClient = new RoomServiceClient(httpUrl, key, secret);
  }

  async createCall(user: PublicUser): Promise<JoinRoomResult> {
    const room = await this.createWithRetry(null, 'call', user.id);
    const token = await this.issueToken(room.code, user.id, user.name, true);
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
      token,
      livekitUrl: this.livekitUrl,
    };
  }

  async createBroadcast(
    user: PublicUser,
    rawTitle: unknown,
  ): Promise<JoinRoomResult> {
    const title = this.sanitizeTitle(rawTitle);
    const room = await this.createWithRetry(title, 'broadcast', user.id);
    const token = await this.issueToken(room.code, user.id, user.name, true);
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
      token,
      livekitUrl: this.livekitUrl,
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

    const token = await this.issueToken(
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
      token,
      livekitUrl: this.livekitUrl,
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
    try {
      await this.roomServiceClient.deleteRoom(code);
    } catch {
    }
    return { ok: true };
  }

  async handleWebhook(
    rawBody: Buffer | undefined,
    authHeader: string | undefined,
  ): Promise<{ ok: boolean }> {
    if (!rawBody || !authHeader) {
      throw new BadRequestException('Missing webhook payload or signature');
    }

    let event;
    try {
      event = await this.webhookReceiver.receive(
        rawBody.toString('utf8'),
        authHeader,
      );
    } catch {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    if (event.event === 'room_finished' && event.room?.name) {
      const normalized = event.room.name.trim().toLowerCase();
      if (ROOM_CODE_REGEX.test(normalized)) {
        await this.roomsRepo.endRoomByCode(normalized);
      }
    }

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

  private async issueToken(
    roomCode: string,
    identity: string,
    name: string,
    canPublish: boolean,
  ): Promise<string> {
    const token = new AccessToken(
      this.livekitApiKey,
      this.livekitApiSecret,
      {
        identity,
        name,
        ttl: '2h',
      },
    );
    token.addGrant({
      roomJoin: true,
      room: roomCode,
      canPublish,
      canSubscribe: true,
    });
    return token.toJwt();
  }
}
