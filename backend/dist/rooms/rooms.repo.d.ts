import { Kysely } from 'kysely';
import { Database, RoomRecord } from '../db/db';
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
export declare class RoomsRepo {
    private readonly db;
    constructor(db: Kysely<Database>);
    createRoom(input: CreateRoomInput): Promise<RoomRecord>;
    findLiveByCode(code: string): Promise<LiveRoomWithHost | undefined>;
    presence(code: string, id: string, joined: boolean): Promise<boolean>;
    expireCall(code: string): Promise<void>;
    renewBroadcast(code: string): Promise<boolean>;
    listLiveBroadcasts(limit: number, offset: number): Promise<BroadcastListItem[]>;
    endRoomByCode(code: string): Promise<void>;
}
