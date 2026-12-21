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
const broadcastDeadline = (0, kysely_1.sql) `coalesce(rooms.call_expires_at, rooms.created_at + interval '30 seconds')`;
const liveDeadline = (0, kysely_1.sql) `case when rooms.type = 'broadcast'
  then ${broadcastDeadline} > now()
  else rooms.call_expires_at is null or rooms.call_expires_at > now() end`;
let RoomsRepo = class RoomsRepo {
    db;
    constructor(db) {
        this.db = db;
    }
    async createRoom(input) {
        return this.db
            .insertInto('rooms')
            .values({ ...input, call_expires_at: (0, kysely_1.sql) `now() + interval '30 seconds'` })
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
            .where(liveDeadline)
            .executeTakeFirst();
    }
    async presence(code, id, joined) {
        const result = joined
            ? await (0, kysely_1.sql) `update rooms set call_expires_at = null,
          call_members = array_append(call_members, ${id}::text)
          where code = ${code} and type = 'call' and is_live
            and (call_expires_at is null or call_expires_at > now())
            and not (${id} = any(call_members))`.execute(this.db)
            : await (0, kysely_1.sql) `update rooms set call_members = array_remove(call_members, ${id}::text),
          call_expires_at = case when cardinality(call_members) = 1
            then now() + interval '30 seconds' else null end
          where code = ${code} and type = 'call' and is_live
            and ${id} = any(call_members)`.execute(this.db);
        return result.numAffectedRows === 1n;
    }
    async expireCall(code) {
        await (0, kysely_1.sql) `update rooms set is_live = false where code = ${code}
      and type = 'call' and is_live and call_expires_at <= now()
      and cardinality(call_members) = 0`.execute(this.db);
    }
    async renewBroadcast(code) {
        const result = await (0, kysely_1.sql) `update rooms set call_expires_at = now() + interval '30 seconds'
      where code = ${code} and type = 'broadcast' and is_live
      and ${broadcastDeadline} > now()`.execute(this.db);
        return result.numAffectedRows === 1n;
    }
    async listLiveBroadcasts(limit, offset) {
        return this.db
            .with('expired', (db) => db
            .updateTable('rooms')
            .set({ is_live: false })
            .where('type', '=', 'broadcast')
            .where('is_live', '=', true)
            .where((0, kysely_1.sql) `${broadcastDeadline} <= now()`))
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
            .where(liveDeadline)
            .orderBy('rooms.created_at', 'desc')
            .limit(limit)
            .offset(offset)
            .execute();
    }
    async endRoomByCode(code) {
        await this.db
            .updateTable('rooms')
            .set({ is_live: false, call_members: [], call_expires_at: null })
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