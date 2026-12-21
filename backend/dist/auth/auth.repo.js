"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthRepo = void 0;
const common_1 = require("@nestjs/common");
const kysely_1 = require("kysely");
const db_1 = require("../db/db");
let AuthRepo = class AuthRepo {
    db;
    constructor(db) {
        this.db = db;
    }
    async upsertGoogleUser(input) {
        return this.db
            .insertInto('users')
            .values(input)
            .onConflict((oc) => oc.column('google_id').doUpdateSet({
            email: input.email,
            name: input.name,
            avatar_url: input.avatar_url,
        }))
            .returningAll()
            .executeTakeFirstOrThrow();
    }
    async createSession(input) {
        await this.db.insertInto('sessions').values(input).execute();
    }
    async findUserByValidTokenHash(token_hash) {
        return this.db
            .selectFrom('sessions')
            .innerJoin('users', 'users.id', 'sessions.user_id')
            .select([
            'users.id',
            'users.google_id',
            'users.email',
            'users.name',
            'users.avatar_url',
            'users.created_at',
        ])
            .where('sessions.token_hash', '=', token_hash)
            .where('sessions.expires_at', '>', new Date())
            .executeTakeFirst();
    }
    async deleteByTokenHash(token_hash) {
        await this.db.deleteFrom('sessions').where('token_hash', '=', token_hash).execute();
    }
    async pruneExpiredForUser(user_id) {
        await this.db
            .deleteFrom('sessions')
            .where('user_id', '=', user_id)
            .where('expires_at', '<=', new Date())
            .execute();
    }
};
exports.AuthRepo = AuthRepo;
exports.AuthRepo = AuthRepo = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(db_1.KYSELY_DB)),
    __metadata("design:paramtypes", [kysely_1.Kysely])
], AuthRepo);
//# sourceMappingURL=auth.repo.js.map