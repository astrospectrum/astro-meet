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
    signalingToken: string;
    signalingUrl?: string;
    host: boolean;
    sfu: boolean;
    iceServers: Array<{
        urls: string | string[];
        username?: string;
        credential?: string;
    }>;
}
export interface SignalingClaims {
    room: string;
    identity: string;
    name: string;
    canPublish: boolean;
    exp: number;
    sfu: boolean;
    host: boolean;
    type: PublicRoom['type'];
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
    joinRoom(codeParam: string, user?: PublicUser): Promise<JoinRoomResult>;
    endRoom(codeParam: string, user: PublicUser): Promise<{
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
    validateSignalingToken(token: unknown): SignalingClaims | null;
    private issueSignalingToken;
    private iceServers;
}
