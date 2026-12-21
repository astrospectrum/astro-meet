import { OnModuleDestroy } from '@nestjs/common';
import { RoomsService } from './rooms.service';
export declare class SignalingGateway implements OnModuleDestroy {
    private readonly rooms;
    private io?;
    constructor(rooms: RoomsService);
    attach(server: import('node:http').Server, origin: string): void;
    end(code: string): void;
    onModuleDestroy(): void;
}
