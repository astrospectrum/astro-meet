"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.BroadcastHub = void 0;
class BroadcastHub {
    worker;
    rooms = new Map();
    async router() {
        const soup = await Promise.resolve().then(() => __importStar(require('mediasoup')));
        this.worker ??= soup.createWorker().then(worker => {
            worker.once('died', () => this.close());
            return worker;
        }).catch(error => {
            this.worker = undefined;
            throw error;
        });
        return (await this.worker).createRouter({ mediaCodecs: [
                { kind: 'audio', mimeType: 'audio/opus', clockRate: 48000, channels: 2 },
                { kind: 'video', mimeType: 'video/VP8', clockRate: 90000 },
            ] });
    }
    close() {
        for (const room of this.rooms.values()) {
            for (const member of room.members)
                member.disconnect(true);
        }
        void this.worker?.then(worker => worker.close()).catch(() => { });
        this.worker = undefined;
    }
    join(socket, code, host) {
        const room = this.rooms.get(code) ?? {
            router: this.router(), members: new Set(), tracks: new Map(),
        };
        if (host && room.host) {
            socket.emit('sfu-error', 'Already broadcasting in another tab. Use a private window to watch.');
            socket.disconnect(true);
            return;
        }
        this.rooms.set(code, room);
        room.members.add(socket);
        if (host)
            room.host = socket;
        let transport;
        const subscriptions = new Map();
        socket.data.setAudio = async (muted) => {
            for (const consumer of subscriptions.values()) {
                if (consumer.kind === 'audio')
                    await (muted ? consumer.pause() : consumer.resume());
            }
        };
        const notify = () => {
            for (const member of room.members) {
                if (member !== room.host)
                    member.emit('sources', [...room.tracks.keys()]);
            }
        };
        socket.once('disconnect', () => {
            room.members.delete(socket);
            if (room.host === socket) {
                room.host = undefined;
                room.tracks.clear();
                notify();
            }
            transport?.close();
            if (!room.members.size) {
                this.rooms.delete(code);
                void room.router.then(router => router.close()).catch(() => { });
            }
        });
        let queue = Promise.resolve();
        socket.on('sfu', (request, ack) => {
            if (typeof ack !== 'function')
                return;
            queue = queue.then(async () => {
                const router = await room.router;
                if (!socket.connected)
                    return;
                const current = transport;
                switch (request.action) {
                    case 'open': {
                        if (current)
                            throw Error('Already connected');
                        const t = await router.createWebRtcTransport({
                            listenInfos: ['udp', 'tcp'].map(protocol => ({
                                protocol,
                                ip: process.env.SFU_ANNOUNCED_ADDRESS ? '0.0.0.0' : '127.0.0.1',
                                announcedAddress: process.env.SFU_ANNOUNCED_ADDRESS || undefined,
                                portRange: { min: 40000, max: 40999 },
                            })),
                        });
                        if (!socket.connected) {
                            t.close();
                            return;
                        }
                        transport = t;
                        return ack({ value: {
                                caps: router.rtpCapabilities, sources: [...room.tracks.keys()],
                                options: { id: t.id, iceParameters: t.iceParameters,
                                    iceCandidates: t.iceCandidates, dtlsParameters: t.dtlsParameters },
                            } });
                    }
                    case 'connect':
                        await current.connect({ dtlsParameters: request.dtlsParameters });
                        return ack({ value: true });
                    case 'publish': {
                        if (!host || [...room.tracks.values()].some(p => p.kind === request.kind))
                            throw Error('Publishing denied');
                        const producer = await current.produce({
                            kind: request.kind, rtpParameters: request.rtpParameters,
                        });
                        if (!socket.connected) {
                            producer.close();
                            return;
                        }
                        room.tracks.set(producer.id, producer);
                        ack({ value: { id: producer.id } });
                        notify();
                        return;
                    }
                    case 'subscribe': {
                        const producerId = request.producerId;
                        if (host || !room.tracks.has(producerId) || subscriptions.has(producerId))
                            throw Error('Invalid source');
                        const c = await current.consume({ producerId, rtpCapabilities: request.caps, paused: true });
                        if (!room.tracks.has(producerId) || !socket.connected) {
                            c.close();
                            throw Error('Source left');
                        }
                        subscriptions.set(producerId, c);
                        c.once('producerclose', () => subscriptions.delete(producerId));
                        return ack({ value: { id: c.id, producerId, kind: c.kind, rtpParameters: c.rtpParameters } });
                    }
                    case 'resume':
                        const consumer = subscriptions.get(request.producerId);
                        if (!(socket.data.muted && consumer.kind === 'audio'))
                            await consumer.resume();
                        return ack({ value: true });
                    default: throw Error('Unknown action');
                }
            }).catch(error => {
                console.warn('Local SFU:', error.message);
                ack({ error: 'Broadcast request failed' });
            });
        });
        void room.router.catch(error => {
            console.error('Cannot start mediasoup:', error.message);
            socket.emit('sfu-error', 'Local media worker unavailable. Check the backend terminal.');
            socket.disconnect(true);
        });
    }
}
exports.BroadcastHub = BroadcastHub;
//# sourceMappingURL=broadcast-hub.js.map