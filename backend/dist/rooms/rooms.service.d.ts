import { IceServer } from './media';
import { PublicUser } from '../auth/auth.service';
import { BroadcastListItem, RoomsRepo } from './rooms.repo';
export interface PublicRoom {
    code: string;
    title: string | null;
    type: 'call' | 'broadcast';
    hostId: string;
    hostName: string;
    isLive: boolean;
    createdAt: Date;
}
export interface JoinRoomResult {
    room: PublicRoom;
    callHostKey?: string;
    signalingToken: string;
    host: boolean;
    sfu: boolean;
    iceServers: IceServer[];
}
export declare class RoomsService {
    private readonly roomsRepo;
    private readonly signalingSecret;
    constructor(roomsRepo: RoomsRepo);
    createCall(user: PublicUser): Promise<JoinRoomResult>;
    createBroadcast(user: PublicUser, rawTitle: unknown): Promise<JoinRoomResult>;
    listBroadcasts(limitParam?: string, offsetParam?: string): Promise<{
        broadcasts: BroadcastListItem[];
    }>;
    joinRoom(codeParam: string, user?: PublicUser, callHostKey?: unknown): Promise<JoinRoomResult>;
    private callHostKey;
    private isHost;
    private connectionDetails;
    endRoom(codeParam: string, user: PublicUser, callHostKey?: unknown): Promise<{
        ok: boolean;
    }>;
    private createWithRetry;
    private generateRoomCode;
    private validateCode;
    private sanitizeTitle;
    private scheduleExpiry;
    presence(code: string, id: string, joined: boolean): Promise<boolean>;
    renewBroadcast(code: string): Promise<boolean>;
    signedPresence(code: string, body: {
        id: string;
        joined: boolean | 'broadcast';
        time: number;
        signature: string;
    }): Promise<{
        changed: boolean;
    }>;
    isLive(code: string): Promise<boolean>;
    private issueSignalingToken;
}
