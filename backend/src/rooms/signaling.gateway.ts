import { Injectable } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { RoomsService, SignalingClaims } from './rooms.service';

type RelayPayload = { to: string; data: unknown };

@Injectable()
export class SignalingGateway {
  private io: Server | null = null;
  constructor(private readonly rooms: RoomsService) {}

  attach(server: import('node:http').Server, origin: string): void {
    this.io = new Server(server, { path: '/signal', cors: { origin, credentials: true } });
    this.io.use((socket, next) => {
      const claims = this.rooms.validateSignalingToken(socket.handshake.auth?.token);
      if (!claims) return next(new Error('Unauthorized signaling connection'));
      socket.data.claims = claims;
      next();
    });
    this.io.on('connection', (socket) => this.connect(socket));
  }

  private connect(socket: Socket): void {
    const claims = socket.data.claims as SignalingClaims;
    const roomName = `room:${claims.room}`;
    const peers = Array.from(this.io!.sockets.adapter.rooms.get(roomName) ?? []).map((id) => {
      const peer = this.io!.sockets.sockets.get(id)!;
      const p = peer.data.claims as SignalingClaims;
      return { socketId: id, identity: p.identity, name: p.name, canPublish: p.canPublish };
    });
    socket.join(roomName);
    socket.emit('peers', peers);
    socket.to(roomName).emit('peer-joined', { socketId: socket.id, identity: claims.identity, name: claims.name, canPublish: claims.canPublish });
    socket.on('signal', (payload: RelayPayload) => {
      if (!payload || typeof payload.to !== 'string') return;
      const target = this.io!.sockets.sockets.get(payload.to);
      if (target?.rooms.has(roomName)) target.emit('signal', { from: socket.id, data: payload.data });
    });
    socket.on('disconnect', () => socket.to(roomName).emit('peer-left', { socketId: socket.id }));
  }
}
