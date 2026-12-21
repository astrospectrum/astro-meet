import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { Database, KYSELY_DB, RoomRecord } from '../db/db';

export interface CreateRoomInput {
  code: string;
  title: string | null;
  type: 'call' | 'broadcast';
  host_id: string;
}

export interface LiveRoomWithHost extends Omit<RoomRecord, 'call_members' | 'call_expires_at'> {
  host_name: string;
}

export interface BroadcastListItem {
  code: string;
  title: string | null;
  hostName: string;
  createdAt: Date;
}

// Reuse the existing deadline column. Legacy broadcasts never had a deadline.
const broadcastDeadline = sql`coalesce(rooms.call_expires_at, rooms.created_at + interval '30 seconds')`;
const liveDeadline = sql<boolean>`case when rooms.type = 'broadcast'
  then ${broadcastDeadline} > now()
  else rooms.call_expires_at is null or rooms.call_expires_at > now() end`;

@Injectable()
export class RoomsRepo {
  constructor(@Inject(KYSELY_DB) private readonly db: Kysely<Database>) {}

  async createRoom(input: CreateRoomInput): Promise<RoomRecord> {
    return this.db
      .insertInto('rooms')
      .values({ ...input, call_expires_at: sql<Date>`now() + interval '30 seconds'` })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async findLiveByCode(code: string): Promise<LiveRoomWithHost | undefined> {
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

  // Serialize changes on the room row, even across different signaling processes.
  async presence(code: string, id: string, joined: boolean): Promise<boolean> {
    const result = joined
      ? await sql`update rooms set call_expires_at = null,
          call_members = array_append(call_members, ${id}::text)
          where code = ${code} and type = 'call' and is_live
            and (call_expires_at is null or call_expires_at > now())
            and not (${id} = any(call_members))`.execute(this.db)
      : await sql`update rooms set call_members = array_remove(call_members, ${id}::text),
          call_expires_at = case when cardinality(call_members) = 1
            then now() + interval '30 seconds' else null end
          where code = ${code} and type = 'call' and is_live
            and ${id} = any(call_members)`.execute(this.db);
    return result.numAffectedRows === 1n;
  }

  async expireCall(code: string) {
    await sql`update rooms set is_live = false where code = ${code}
      and type = 'call' and is_live and call_expires_at <= now()
      and cardinality(call_members) = 0`.execute(this.db);
  }

  async renewBroadcast(code: string): Promise<boolean> {
    const result = await sql`update rooms set call_expires_at = now() + interval '30 seconds'
      where code = ${code} and type = 'broadcast' and is_live
      and ${broadcastDeadline} > now()`.execute(this.db);
    return result.numAffectedRows === 1n;
  }

  async listLiveBroadcasts(limit: number, offset: number): Promise<BroadcastListItem[]> {
    // One database round trip. Both operations see the same snapshot, so the
    // SELECT still filters deadlines even when cleanup handles an expired row.
    return this.db
      .with('expired', (db) =>
        db
          .updateTable('rooms')
          .set({ is_live: false })
          .where('type', '=', 'broadcast')
          .where('is_live', '=', true)
          .where(sql<boolean>`${broadcastDeadline} <= now()`),
      )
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

  async endRoomByCode(code: string): Promise<void> {
    await this.db
      .updateTable('rooms')
      .set({ is_live: false, call_members: [], call_expires_at: null })
      .where('code', '=', code)
      .where('is_live', '=', true)
      .execute();
  }
}
