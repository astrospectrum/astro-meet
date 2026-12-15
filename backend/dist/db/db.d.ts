import { OnModuleDestroy } from '@nestjs/common';
import { Generated, Insertable, Kysely, Selectable, Updateable } from 'kysely';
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
export declare const KYSELY_DB: unique symbol;
export declare function createKysely(): Kysely<Database>;
export declare class DbModule implements OnModuleDestroy {
    private readonly db;
    constructor(db: Kysely<Database>);
    onModuleDestroy(): Promise<void>;
}
