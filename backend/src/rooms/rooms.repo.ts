import { Inject, Injectable } from '@nestjs/common';
import { Kysely } from 'kysely';
import { Database, KYSELY_DB, RoomRecord } from '../db/db';

export interface CreateRoomInput {
  code: string;
  title: string | null;
  type: 'call' | 'broadcast';
  host_id: string;
}

export interface LiveRoomWithHost extends RoomRecord {
  host_name: string;
}

export interface BroadcastListItem {
  code: string;
  title: string | null;
  hostName: string;
  createdAt: Date;
}

@Injectable()
export class RoomsRepo {
  constructor(@Inject(KYSELY_DB) private readonly db: Kysely<Database>) {}

  async createRoom(input: CreateRoomInput): Promise<RoomRecord> {
    return this.db
      .insertInto('rooms')
      .values(input)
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
      .executeTakeFirst();
  }

  async listLiveBroadcasts(
    limit: number,
    offset: number,
  ): Promise<BroadcastListItem[]> {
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

  async endRoomByCode(code: string): Promise<void> {
    await this.db
      .updateTable('rooms')
      .set({ is_live: false })
      .where('code', '=', code)
      .where('is_live', '=', true)
      .execute();
  }
}
