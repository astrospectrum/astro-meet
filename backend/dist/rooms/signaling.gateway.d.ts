import { RoomsService } from './rooms.service';
export declare class SignalingGateway {
    private readonly rooms;
    private io;
    constructor(rooms: RoomsService);
    attach(server: import('node:http').Server, origin: string): void;
    private connect;
}
