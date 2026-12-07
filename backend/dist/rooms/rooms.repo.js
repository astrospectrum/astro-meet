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
exports.RoomsRepo = void 0;
const common_1 = require("@nestjs/common");
const kysely_1 = require("kysely");
const db_1 = require("../db/db");
let RoomsRepo = class RoomsRepo {
    db;
    constructor(db) {
        this.db = db;
    }
    async createRoom(input) {
        return this.db
            .insertInto('rooms')
            .values(input)
            .returningAll()
            .executeTakeFirstOrThrow();
    }
    async findLiveByCode(code) {
        return this.db
            .selectFrom('rooms')
            .innerJoin('users', 'users.id', 'rooms.host_id')
            .select([
            'rooms.id',
            'rooms.code',
            'rooms.title',
            'rooms.type',
            'rooms.host_id',
            'rooms.is_live',
            'rooms.created_at',
            'users.name as host_name',
        ])
            .where('rooms.code', '=', code)
            .where('rooms.is_live', '=', true)
            .executeTakeFirst();
    }
    async listLiveBroadcasts(limit, offset) {
        return this.db
            .selectFrom('rooms')
            .innerJoin('users', 'users.id', 'rooms.host_id')
            .select([
            'rooms.code as code',
            'rooms.title as title',
            'users.name as hostName',
            'rooms.created_at as createdAt',
        ])
            .where('rooms.is_live', '=', true)
            .where('rooms.type', '=', 'broadcast')
            .orderBy('rooms.created_at', 'desc')
            .limit(limit)
            .offset(offset)
            .execute();
    }
    async endRoomByCode(code) {
        await this.db
            .updateTable('rooms')
            .set({ is_live: false })
            .where('code', '=', code)
            .where('is_live', '=', true)
            .execute();
    }
};
exports.RoomsRepo = RoomsRepo;
exports.RoomsRepo = RoomsRepo = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(db_1.KYSELY_DB)),
    __metadata("design:paramtypes", [kysely_1.Kysely])
], RoomsRepo);
//# sourceMappingURL=rooms.repo.js.map