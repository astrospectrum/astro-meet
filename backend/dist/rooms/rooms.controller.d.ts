import { type AuthenticatedRequest } from '../auth/auth.guard';
import { BroadcastListItem } from './rooms.repo';
import { JoinRoomResult, RoomsService } from './rooms.service';
interface CreateBroadcastBody {
    title?: unknown;
}
export declare class RoomsController {
    private readonly roomsService;
    constructor(roomsService: RoomsService);
    createCall(req: AuthenticatedRequest): Promise<JoinRoomResult>;
    createBroadcast(req: AuthenticatedRequest, body: CreateBroadcastBody): Promise<JoinRoomResult>;
    listBroadcasts(limit?: string, offset?: string): Promise<{
        broadcasts: BroadcastListItem[];
    }>;
    webhook(req: AuthenticatedRequest, authHeader?: string): Promise<{
        ok: boolean;
    }>;
    joinRoom(code: string, req: AuthenticatedRequest): Promise<JoinRoomResult>;
    endRoom(code: string, req: AuthenticatedRequest): Promise<{
        ok: boolean;
    }>;
}
export {};
