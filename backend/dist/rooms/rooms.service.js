"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RoomsService = void 0;
const crypto = __importStar(require("node:crypto"));
const common_1 = require("@nestjs/common");
const livekit_server_sdk_1 = require("livekit-server-sdk");
const rooms_repo_1 = require("./rooms.repo");
const ROOM_CODE_REGEX = /^[a-z0-9]{4}-[a-z0-9]{4}$/;
const ROOM_CODE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
let RoomsService = class RoomsService {
    roomsRepo;
    livekitUrl;
    livekitApiKey;
    livekitApiSecret;
    webhookReceiver;
    roomServiceClient;
    constructor(roomsRepo) {
        this.roomsRepo = roomsRepo;
        const url = process.env.LIVEKIT_URL;
        const key = process.env.LIVEKIT_API_KEY;
        const secret = process.env.LIVEKIT_API_SECRET;
        if (!url || !key || !secret) {
            throw new Error('LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET environment variables are required');
        }
        this.livekitUrl = url;
        this.livekitApiKey = key;
        this.livekitApiSecret = secret;
        this.webhookReceiver = new livekit_server_sdk_1.WebhookReceiver(key, secret);
        const httpUrl = url.replace(/^ws(s?):\/\//i, 'http$1://');
        this.roomServiceClient = new livekit_server_sdk_1.RoomServiceClient(httpUrl, key, secret);
    }
    async createCall(user) {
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
    async createBroadcast(user, rawTitle) {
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
    async listBroadcasts(limitParam, offsetParam) {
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
    async joinRoom(codeParam, user) {
        const code = this.validateCode(codeParam);
        const room = await this.roomsRepo.findLiveByCode(code);
        if (!room) {
            throw new common_1.NotFoundException('Room not found or has ended');
        }
        if (room.type === 'call' && !user) {
            throw new common_1.UnauthorizedException('Sign in required to join this call');
        }
        const canPublish = room.type === 'call' ? true : user?.id === room.host_id;
        const identity = user
            ? user.id
            : `guest-${crypto.randomBytes(8).toString('hex')}`;
        const displayName = user ? user.name : 'Guest';
        const token = await this.issueToken(room.code, identity, displayName, canPublish);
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
    async endRoom(codeParam, user) {
        const code = this.validateCode(codeParam);
        const room = await this.roomsRepo.findLiveByCode(code);
        if (!room) {
            throw new common_1.NotFoundException('Room not found or has ended');
        }
        if (room.host_id !== user.id) {
            throw new common_1.ForbiddenException('Only the host can end this room');
        }
        await this.roomsRepo.endRoomByCode(code);
        try {
            await this.roomServiceClient.deleteRoom(code);
        }
        catch {
        }
        return { ok: true };
    }
    async handleWebhook(rawBody, authHeader) {
        if (!rawBody || !authHeader) {
            throw new common_1.BadRequestException('Missing webhook payload or signature');
        }
        let event;
        try {
            event = await this.webhookReceiver.receive(rawBody.toString('utf8'), authHeader);
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid webhook signature');
        }
        if (event.event === 'room_finished' && event.room?.name) {
            const normalized = event.room.name.trim().toLowerCase();
            if (ROOM_CODE_REGEX.test(normalized)) {
                await this.roomsRepo.endRoomByCode(normalized);
            }
        }
        return { ok: true };
    }
    async createWithRetry(title, type, hostId) {
        for (let attempt = 0; attempt < 3; attempt++) {
            const code = this.generateRoomCode();
            try {
                return await this.roomsRepo.createRoom({
                    code,
                    title,
                    type,
                    host_id: hostId,
                });
            }
            catch (err) {
                const pgCode = typeof err === 'object' && err !== null && 'code' in err
                    ? err.code
                    : undefined;
                if (pgCode !== '23505' || attempt === 2) {
                    throw err;
                }
            }
        }
        throw new Error('Failed to generate unique room code');
    }
    generateRoomCode() {
        const chars = [];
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
    validateCode(code) {
        const normalized = typeof code === 'string' ? code.trim().toLowerCase() : '';
        if (!ROOM_CODE_REGEX.test(normalized)) {
            throw new common_1.BadRequestException('Invalid room code format');
        }
        return normalized;
    }
    sanitizeTitle(title) {
        if (title === undefined || title === null) {
            return null;
        }
        if (typeof title !== 'string') {
            throw new common_1.BadRequestException('Title must be a string');
        }
        const trimmed = title.trim().slice(0, 80);
        return trimmed.length > 0 ? trimmed : null;
    }
    async issueToken(roomCode, identity, name, canPublish) {
        const token = new livekit_server_sdk_1.AccessToken(this.livekitApiKey, this.livekitApiSecret, {
            identity,
            name,
            ttl: '2h',
        });
        token.addGrant({
            roomJoin: true,
            room: roomCode,
            canPublish,
            canSubscribe: true,
        });
        return token.toJwt();
    }
};
exports.RoomsService = RoomsService;
exports.RoomsService = RoomsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [rooms_repo_1.RoomsRepo])
], RoomsService);
//# sourceMappingURL=rooms.service.js.map