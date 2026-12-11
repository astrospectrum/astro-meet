"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SignalingGateway = void 0;
const common_1 = require("@nestjs/common");
const socket_io_1 = require("socket.io");
const rooms_service_1 = require("./rooms.service");
let SignalingGateway = class SignalingGateway {
    rooms;
    io = null;
    constructor(rooms) {
        this.rooms = rooms;
    }
    attach(server, origin) {
        this.io = new socket_io_1.Server(server, { path: '/signal', cors: { origin, credentials: true } });
        this.io.use((socket, next) => {
            const claims = this.rooms.validateSignalingToken(socket.handshake.auth?.token);
            if (!claims)
                return next(new Error('Unauthorized signaling connection'));
            socket.data.claims = claims;
            next();
        });
        this.io.on('connection', (socket) => this.connect(socket));
    }
    connect(socket) {
        const claims = socket.data.claims;
        const roomName = `room:${claims.room}`;
        const peers = Array.from(this.io.sockets.adapter.rooms.get(roomName) ?? []).map((id) => {
            const peer = this.io.sockets.sockets.get(id);
            const p = peer.data.claims;
            return { socketId: id, identity: p.identity, name: p.name, canPublish: p.canPublish };
        });
        socket.join(roomName);
        socket.emit('peers', peers);
        socket.to(roomName).emit('peer-joined', { socketId: socket.id, identity: claims.identity, name: claims.name, canPublish: claims.canPublish });
        socket.on('signal', (payload) => {
            if (!payload || typeof payload.to !== 'string')
                return;
            const target = this.io.sockets.sockets.get(payload.to);
            if (target?.rooms.has(roomName))
                target.emit('signal', { from: socket.id, data: payload.data });
        });
        socket.on('disconnect', () => socket.to(roomName).emit('peer-left', { socketId: socket.id }));
    }
};
exports.SignalingGateway = SignalingGateway;
exports.SignalingGateway = SignalingGateway = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [rooms_service_1.RoomsService])
], SignalingGateway);
//# sourceMappingURL=signaling.gateway.js.map