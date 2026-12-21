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
const media_1 = require("./media");
const crypto = __importStar(require("node:crypto"));
const common_1 = require("@nestjs/common");
const rooms_repo_1 = require("./rooms.repo");
const ROOM_CODE_REGEX = /^[a-z0-9]{4}-[a-z0-9]{4}$/;
const ROOM_CODE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
let RoomsService = class RoomsService {
    roomsRepo;
    signalingSecret;
    constructor(roomsRepo) {
        this.roomsRepo = roomsRepo;
        this.signalingSecret = process.env.SIGNALING_SECRET ?? '';
        if (this.signalingSecret.length < 32) {
            throw new Error('SIGNALING_SECRET must be at least 32 characters');
        }
    }
    async createCall(user) {
        const room = await this.createWithRetry(null, 'call', user.id);
        this.scheduleExpiry(room.code);
        const callHostKey = this.callHostKey(room);
        const details = await this.connectionDetails({ ...room, host_name: user.name }, user, callHostKey);
        return { ...details, callHostKey };
    }
    async createBroadcast(user, rawTitle) {
        const title = this.sanitizeTitle(rawTitle);
        const room = await this.createWithRetry(title, 'broadcast', user.id);
        return this.connectionDetails({ ...room, host_name: user.name }, user);
    }
    async listBroadcasts(limitParam, offsetParam) {
        const parsedLimit = limitParam !== undefined ? Number(limitParam) : 20;
        const limit = Number.isFinite(parsedLimit) ? Math.min(50, Math.max(1, Math.trunc(parsedLimit))) : 20;
        const parsedOffset = offsetParam !== undefined ? Number(offsetParam) : 0;
        const offset = Number.isFinite(parsedOffset) ? Math.max(0, Math.trunc(parsedOffset)) : 0;
        const broadcasts = await this.roomsRepo.listLiveBroadcasts(limit, offset);
        return { broadcasts };
    }
    async joinRoom(codeParam, user, callHostKey) {
        const code = this.validateCode(codeParam);
        const room = await this.roomsRepo.findLiveByCode(code);
        if (!room) {
            throw new common_1.NotFoundException('Room not found or has ended');
        }
        if (room.type === 'call' && !user) {
            throw new common_1.UnauthorizedException('Sign in required to join this call');
        }
        return this.connectionDetails(room, user, callHostKey);
    }
    callHostKey(room) {
        return crypto.createHmac('sha256', this.signalingSecret)
            .update(JSON.stringify(['call-host-v1', room.id, room.code, room.host_id]))
            .digest('base64url');
    }
    isHost(room, user, key) {
        if (!user || user.id !== room.host_id)
            return false;
        if (room.type === 'broadcast')
            return true;
        if (typeof key !== 'string')
            return false;
        const expected = Buffer.from(this.callHostKey(room));
        return Buffer.byteLength(key) === expected.length && crypto.timingSafeEqual(Buffer.from(key), expected);
    }
    async connectionDetails(room, user, callHostKey) {
        const host = this.isHost(room, user, callHostKey);
        const sfu = (0, media_1.useSfu)(room.type);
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
            iceServers: await (0, media_1.iceServers)(),
        };
    }
    async endRoom(codeParam, user, callHostKey) {
        const code = this.validateCode(codeParam);
        const room = await this.roomsRepo.findLiveByCode(code);
        if (!room) {
            throw new common_1.NotFoundException('Room not found or has ended');
        }
        if (!this.isHost(room, user, callHostKey)) {
            throw new common_1.ForbiddenException('Only the host can end this room');
        }
        await this.roomsRepo.endRoomByCode(code);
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
        const group = () => Array.from({ length: 4 }, () => ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)]).join('');
        return `${group()}-${group()}`;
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
    scheduleExpiry(code) {
        setTimeout(() => {
            void this.roomsRepo.expireCall(code).catch(() => console.warn('Could not finalize call expiry'));
        }, 30_000).unref();
    }
    async presence(code, id, joined) {
        const changed = await this.roomsRepo.presence(code, id, joined);
        if (changed && !joined)
            this.scheduleExpiry(code);
        return changed;
    }
    renewBroadcast(code) {
        return this.roomsRepo.renewBroadcast(this.validateCode(code));
    }
    async signedPresence(code, body) {
        if (!body ||
            typeof body.id !== 'string' ||
            !/^[\w-]{1,64}$/.test(body.id) ||
            (typeof body.joined !== 'boolean' && body.joined !== 'broadcast') ||
            !Number.isSafeInteger(body.time) ||
            Math.abs(Date.now() - body.time) > 30_000 ||
            typeof body.signature !== 'string') {
            throw new common_1.UnauthorizedException();
        }
        const expected = crypto
            .createHmac('sha256', this.signalingSecret)
            .update(`presence:${code}:${body.id}:${body.joined}:${body.time}`)
            .digest();
        const received = Buffer.from(body.signature, 'base64url');
        if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
            throw new common_1.UnauthorizedException();
        }
        if (body.joined === 'broadcast')
            return { changed: await this.renewBroadcast(code) };
        return { changed: await this.presence(this.validateCode(code), body.id, body.joined) };
    }
    async isLive(code) {
        return !!(await this.roomsRepo.findLiveByCode(this.validateCode(code)));
    }
    issueSignalingToken(payload) {
        const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
        const signature = crypto.createHmac('sha256', this.signalingSecret).update(encoded).digest('base64url');
        return `${encoded}.${signature}`;
    }
};
exports.RoomsService = RoomsService;
exports.RoomsService = RoomsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [rooms_repo_1.RoomsRepo])
], RoomsService);
//# sourceMappingURL=rooms.service.js.map