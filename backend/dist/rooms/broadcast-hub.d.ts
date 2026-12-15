import type { Socket } from 'socket.io';
export declare class BroadcastHub {
    private worker?;
    private rooms;
    private router;
    close(): void;
    join(socket: Socket, code: string, host: boolean): void;
}
