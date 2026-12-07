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
exports.AuthService = void 0;
const crypto = __importStar(require("node:crypto"));
const common_1 = require("@nestjs/common");
const google_auth_library_1 = require("google-auth-library");
const users_repo_1 = require("../users/users.repo");
const auth_repo_1 = require("./auth.repo");
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
let AuthService = class AuthService {
    usersRepo;
    authRepo;
    googleClientId;
    oauthClient;
    constructor(usersRepo, authRepo) {
        this.usersRepo = usersRepo;
        this.authRepo = authRepo;
        const clientId = process.env.GOOGLE_CLIENT_ID;
        if (!clientId) {
            throw new Error('GOOGLE_CLIENT_ID environment variable is required');
        }
        this.googleClientId = clientId;
        this.oauthClient = new google_auth_library_1.OAuth2Client(clientId);
    }
    async verifyGoogleAndCreateSession(idToken) {
        if (typeof idToken !== 'string' || !idToken.trim()) {
            throw new common_1.BadRequestException('idToken is required');
        }
        let payload;
        try {
            const ticket = await this.oauthClient.verifyIdToken({
                idToken: idToken.trim(),
                audience: this.googleClientId,
            });
            payload = ticket.getPayload();
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid Google ID token');
        }
        if (!payload?.sub || !payload.email || payload.email_verified === false) {
            throw new common_1.UnauthorizedException('Google account verification failed');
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
    async getUserBySessionToken(rawToken) {
        if (typeof rawToken !== 'string' || !rawToken) {
            return null;
        }
        const tokenHash = this.hashToken(rawToken);
        const userRecord = await this.authRepo.findUserByValidTokenHash(tokenHash);
        return userRecord ? this.toPublicUser(userRecord) : null;
    }
    async logout(rawToken) {
        if (typeof rawToken !== 'string' || !rawToken) {
            return;
        }
        await this.authRepo.deleteByTokenHash(this.hashToken(rawToken));
    }
    hashToken(rawToken) {
        return crypto.createHash('sha256').update(rawToken).digest('hex');
    }
    toPublicUser(user) {
        return {
            id: user.id,
            email: user.email,
            name: user.name,
            avatarUrl: user.avatar_url,
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [users_repo_1.UsersRepo,
        auth_repo_1.AuthRepo])
], AuthService);
//# sourceMappingURL=auth.service.js.map