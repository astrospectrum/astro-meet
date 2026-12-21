import { type AuthenticatedRequest } from '../auth/auth.guard';
import { BroadcastListItem } from './rooms.repo';
import { JoinRoomResult, RoomsService } from './rooms.service';
import { SignalingGateway } from './signaling.gateway';
interface CreateBroadcastBody {
    title?: unknown;
}
export declare class RoomsController {
    private readonly roomsService;
    private readonly gateway;
    constructor(roomsService: RoomsService, gateway: SignalingGateway);
    createCall(req: AuthenticatedRequest): Promise<JoinRoomResult>;
    createBroadcast(req: AuthenticatedRequest, body: CreateBroadcastBody): Promise<JoinRoomResult>;
    listBroadcasts(limit?: string, offset?: string): Promise<{
        broadcasts: BroadcastListItem[];
    }>;
    live(code: string): Promise<{
        live: boolean;
    }>;
    presence(code: string, body: Parameters<RoomsService['signedPresence']>[1]): Promise<{
        changed: boolean;
    }>;
    joinRoom(code: string, req: AuthenticatedRequest, callHostKey?: unknown): Promise<JoinRoomResult>;
    endRoom(code: string, req: AuthenticatedRequest, callHostKey?: unknown): Promise<{
        ok: boolean;
    }>;
}
export {};
