import { Kysely } from 'kysely';
import { Database, RoomRecord } from '../db/db';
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
export declare class RoomsRepo {
    private readonly db;
    constructor(db: Kysely<Database>);
    createRoom(input: CreateRoomInput): Promise<RoomRecord>;
    findLiveByCode(code: string): Promise<LiveRoomWithHost | undefined>;
    listLiveBroadcasts(limit: number, offset: number): Promise<BroadcastListItem[]>;
    endRoomByCode(code: string): Promise<void>;
}
