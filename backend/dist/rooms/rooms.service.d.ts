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
    token: string;
    livekitUrl: string;
}
export declare class RoomsService {
    private readonly roomsRepo;
    private readonly livekitUrl;
    private readonly livekitApiKey;
    private readonly livekitApiSecret;
    private readonly webhookReceiver;
    private readonly roomServiceClient;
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
    handleWebhook(rawBody: Buffer | undefined, authHeader: string | undefined): Promise<{
        ok: boolean;
    }>;
    private createWithRetry;
    private generateRoomCode;
    private validateCode;
    private sanitizeTitle;
    private issueToken;
}
