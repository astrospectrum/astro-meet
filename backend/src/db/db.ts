import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import {
  Generated,
  Insertable,
  Kysely,
  PostgresDialect,
  Selectable,
  Updateable,
} from 'kysely';
import { Pool } from 'pg';

export interface UsersTable {
  id: Generated<string>;
  google_id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  created_at: Generated<Date>;
}

export interface SessionsTable {
  id: Generated<string>;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  created_at: Generated<Date>;
}

export interface RoomsTable {
  id: Generated<string>;
  code: string;
  title: string | null;
  type: 'call' | 'broadcast';
  host_id: string;
  is_live: Generated<boolean>;
  call_expires_at: Date | null;
  call_members: Generated<string[]>;
  created_at: Generated<Date>;
}

export interface Database {
  users: UsersTable;
  sessions: SessionsTable;
  rooms: RoomsTable;
}

export type UserRecord = Selectable<UsersTable>;
export type NewUserRecord = Insertable<UsersTable>;
export type UserUpdate = Updateable<UsersTable>;

export type SessionRecord = Selectable<SessionsTable>;
export type NewSessionRecord = Insertable<SessionsTable>;
export type SessionUpdate = Updateable<SessionsTable>;

export type RoomRecord = Selectable<RoomsTable>;
export type NewRoomRecord = Insertable<RoomsTable>;
export type RoomUpdate = Updateable<RoomsTable>;

export const KYSELY_DB = Symbol('KYSELY_DB');

export function createKysely(): Kysely<Database> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required');
  }
  return new Kysely<Database>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString,
        max: 10,
        ssl: true,
      }),
    }),
  });
}

@Global()
@Module({
  providers: [
    {
      provide: KYSELY_DB,
      useFactory: () => createKysely(),
    },
  ],
  exports: [KYSELY_DB],
})
export class DbModule implements OnModuleDestroy {
  constructor(@Inject(KYSELY_DB) private readonly db: Kysely<Database>) {}

  async onModuleDestroy(): Promise<void> {
    await this.db.destroy();
  }
}
