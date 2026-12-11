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
const crypto = __importStar(require("node:crypto"));
const http = __importStar(require("node:http"));
const socket_io_1 = require("socket.io");
const secret = process.env.SIGNALING_SECRET ?? '';
const origin = process.env.FRONTEND_URL?.replace(/\/+$/, '') ?? false;
const roomCode = /^[a-z0-9]{4}-[a-z0-9]{4}$/;
function claimsFor(token) {
    if (typeof token !== 'string' || secret.length < 32)
        return null;
    const [encoded, signature] = token.split('.');
    if (!encoded || !signature)
        return null;
    const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected)))
        return null;
    try {
        const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
        if (!roomCode.test(claims.room) || !claims.identity || !claims.name || !Number.isFinite(claims.exp) || claims.exp < Date.now())
            return null;
        return claims;
    }
    catch {
        return null;
    }
}
const server = http.createServer();
const io = new socket_io_1.Server(server, { path: '/signal', cors: { origin, credentials: true } });
io.use((socket, next) => {
    const claims = claimsFor(socket.handshake.auth?.token);
    if (!claims)
        return next(new Error('Unauthorized signaling connection'));
    socket.data.claims = claims;
    next();
});
io.on('connection', (socket) => {
    const claims = socket.data.claims;
    const name = `room:${claims.room}`;
    const peers = Array.from(io.sockets.adapter.rooms.get(name) ?? []).map((id) => {
        const peer = io.sockets.sockets.get(id);
        const value = peer.data.claims;
        return { socketId: id, identity: value.identity, name: value.name, canPublish: value.canPublish };
    });
    socket.join(name);
    socket.emit('peers', peers);
    socket.to(name).emit('peer-joined', { socketId: socket.id, identity: claims.identity, name: claims.name, canPublish: claims.canPublish });
    socket.on('signal', (payload) => {
        if (!payload || typeof payload.to !== 'string')
            return;
        const target = io.sockets.sockets.get(payload.to);
        if (target?.rooms.has(name))
            target.emit('signal', { from: socket.id, data: payload.data });
    });
    socket.on('disconnect', () => socket.to(name).emit('peer-left', { socketId: socket.id }));
});
exports.default = server;
//# sourceMappingURL=signal.server.js.map