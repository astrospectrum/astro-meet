import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Server } from 'socket.io';
import { RoomsService } from './rooms.service';

const gateway: {
  attach(io: Server, rooms: RoomsService): void;
  end(io: Server, code: string): void;
} = require('../../../signal/rooms.js');

@Injectable()
export class SignalingGateway implements OnModuleDestroy {
  private io?: Server;
  constructor(private readonly rooms: RoomsService) {}

  attach(server: import('node:http').Server, origin: string) {
    this.io = new Server(server, { path: '/signal', cors: { origin, credentials: true } });
    gateway.attach(this.io, this.rooms);
  }

  end(code: string) {
    if (this.io) gateway.end(this.io, code);
  }

  onModuleDestroy() {
    this.io?.disconnectSockets(true);
  }
}
