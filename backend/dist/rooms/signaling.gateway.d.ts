import { RoomsService } from './rooms.service';
export declare class SignalingGateway {
    private readonly rooms;
    private readonly hub;
    onModuleDestroy(): void;
    private io;
    constructor(rooms: RoomsService);
    end(code: string): void;
    attach(server: import('node:http').Server, origin: string): void;
    private connect;
}
