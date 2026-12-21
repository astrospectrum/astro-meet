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
const broadcast_hub_1 = require("./broadcast-hub");
const common_1 = require("@nestjs/common");
const socket_io_1 = require("socket.io");
const rooms_service_1 = require("./rooms.service");
let SignalingGateway = class SignalingGateway {
    rooms;
    hub = new broadcast_hub_1.BroadcastHub();
    onModuleDestroy() { this.hub.close(); }
    io = null;
    constructor(rooms) {
        this.rooms = rooms;
    }
    end(code) {
        const channel = 'room:' + code;
        this.io?.to(channel).emit('ended');
        this.io?.in(channel).disconnectSockets(true);
    }
    attach(server, origin) {
        this.io = new socket_io_1.Server(server, { path: '/signal', cors: { origin, credentials: true } });
        this.io.use((socket, next) => {
            const claims = this.rooms.validateSignalingToken(socket.handshake.auth?.token);
            if (!claims)
                return next(new Error('Unauthorized signaling connection'));
            socket.data.claims = claims;
            if (claims.type === 'call') {
                const id = socket.id;
                const leave = () => {
                    void this.rooms.presence(claims.room, id, false)
                        .catch(() => console.warn('Could not release call membership'));
                };
                void this.rooms.presence(claims.room, id, true).then(joined => {
                    if (!joined)
                        return next(new Error('Room ended'));
                    if (socket.conn.readyState !== 'open')
                        return leave();
                    socket.once('disconnect', leave);
                    next();
                }).catch(() => next(new Error('Room unavailable')));
                return;
            }
            void this.rooms.isLive(claims.room).then(live => next(live ? undefined : new Error('Room ended'))).catch(() => next(new Error('Room unavailable')));
        });
        this.io.on('connection', (socket) => this.connect(socket));
    }
    connect(socket) {
        const claims = socket.data.claims;
        const io = this.io;
        const { room, type, host, sfu } = claims;
        const channel = 'room:' + room;
        const members = () => [...(io.sockets.adapter.rooms.get(channel) ?? [])]
            .map(id => io.sockets.sockets.get(id)).filter((peer) => !!peer);
        const others = members();
        if (type === 'call' && others.length >= 4) {
            socket.emit('room-full', { limit: 4 });
            socket.disconnect(true);
            return;
        }
        if (type === 'broadcast' && host && others.some(p => p.data.claims.host)) {
            socket.emit('rejected', 'This account is already broadcasting. Watch in a private window.');
            socket.disconnect(true);
            return;
        }
        const info = (p) => ({
            socketId: p.id, name: p.data.claims.name, canPublish: p.data.claims.canPublish,
        });
        const roster = () => {
            const all = members();
            io.to(channel).emit('audience', type === 'call' ? all.length : all.filter(p => !p.data.claims.host).length);
            for (const owner of all.filter(p => p.data.claims.host)) {
                owner.emit('participant-list', all.filter(p => !p.data.claims.host).map(p => ({
                    id: p.id, name: p.data.claims.name, muted: !!p.data.muted,
                })));
            }
        };
        socket.join(channel);
        if (type === 'broadcast' && host) {
            const end = () => {
                io.to(channel).emit('ended');
                io.in(channel).disconnectSockets(true);
            };
            const heartbeat = async () => {
                try {
                    if (!await this.rooms.renewBroadcast(room) && socket.connected)
                        end();
                }
                catch {
                    console.warn('Could not refresh broadcast presence');
                }
            };
            void heartbeat();
            const timer = setInterval(heartbeat, 10_000);
            socket.once('disconnect', () => {
                clearInterval(timer);
                setTimeout(async () => {
                    if (!members().length || members().some(peer => peer.data.claims.host))
                        return;
                    try {
                        if (!await this.rooms.isLive(room))
                            end();
                    }
                    catch {
                        console.warn('Could not check broadcast expiry');
                    }
                }, 31_000).unref();
            });
        }
        let lastStart = 0;
        let speaking = false;
        socket.on('speaking', active => {
            if (!socket.connected || !claims.canPublish || typeof active !== 'boolean')
                return;
            if (active) {
                if (socket.data.muted || Date.now() - lastStart < 250)
                    return;
                lastStart = Date.now();
            }
            else if (!speaking)
                return;
            speaking = active;
            socket.to(channel).emit('speaker', { id: sfu ? 'host' : socket.id, active });
        });
        let recent = [];
        socket.on('social', payload => {
            if (!socket.connected || !payload || typeof payload.text !== 'string')
                return;
            const text = payload.text.trim();
            const reaction = payload.kind === 'reaction';
            if (!text || text.length > 400 || (!reaction && payload.kind !== 'chat'))
                return;
            if (reaction && !['❤️', '👏', '🔥', '😂', '👍', '🎉'].includes(text))
                return;
            const now = Date.now();
            recent = recent.filter(time => now - time < 4000);
            if (recent.length >= 6) {
                socket.emit('social-limit');
                return;
            }
            recent.push(now);
            io.to(channel).emit('social', {
                id: socket.id + '-' + now + '-' + recent.length, sender: socket.id,
                name: claims.name, host, text, kind: payload.kind, time: now,
            });
        });
        roster();
        socket.on('disconnect', () => {
            if (speaking)
                socket.to(channel).emit('speaker', { id: sfu ? 'host' : socket.id, active: false });
            roster();
            if (!sfu)
                socket.to(channel).emit('peer-left', { socketId: socket.id });
        });
        socket.on('host-control', (command, ack) => {
            if (!host || !command || !socket.connected)
                return;
            if (command.action === 'end') {
                socket.to(channel).emit('ended');
                socket.to(channel).disconnectSockets(true);
                if (typeof ack === 'function')
                    ack();
                return;
            }
            const peer = io.sockets.sockets.get(command.target);
            if (!peer?.rooms.has(channel) || peer.data.claims.host)
                return;
            if (command.action === 'remove') {
                peer.emit('removed');
                peer.disconnect(true);
            }
            else if (command.action === 'mute' && type === 'call') {
                peer.data.muted = true;
                peer.emit('mute-mic');
                roster();
            }
            else if (type === 'broadcast' && command.action === 'audio' && typeof command.muted === 'boolean') {
                peer.data.muted = command.muted;
                if (sfu)
                    void peer.data.setAudio(command.muted).catch(() => socket.emit('control-error'));
                peer.emit('viewer-audio', command.muted);
                roster();
            }
        });
        socket.on('mic', muted => {
            if (type !== 'call' || typeof muted !== 'boolean')
                return;
            socket.data.muted = muted;
            roster();
        });
        if (sfu) {
            this.hub.join(socket, room, host);
            return;
        }
        const visible = others.filter(p => type === 'call' || host || p.data.claims.host);
        socket.emit('peers', visible.map(info));
        for (const p of visible)
            p.emit('peer-joined', info(socket));
        socket.on('signal', payload => {
            const peer = io.sockets.sockets.get(payload?.to);
            if (!peer?.rooms.has(channel) || peer === socket)
                return;
            if (type === 'broadcast' && !host && (!peer.data.claims.host || payload.data?.type === 'offer'))
                return;
            peer.emit('signal', { from: socket.id, name: claims.name, data: payload.data });
        });
    }
};
exports.SignalingGateway = SignalingGateway;
exports.SignalingGateway = SignalingGateway = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [rooms_service_1.RoomsService])
], SignalingGateway);
//# sourceMappingURL=signaling.gateway.js.map