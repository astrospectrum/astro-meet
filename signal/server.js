const crypto = require('node:crypto');
const http = require('node:http');
const { Server } = require('socket.io');

const secret = process.env.SIGNALING_SECRET || '';
const origin = (process.env.FRONTEND_URL || '').replace(/\/+$/, '') || false;
const roomCode = /^[a-z0-9]{4}-[a-z0-9]{4}$/;

function claimsFor(token) {
  if (typeof token !== 'string' || secret.length < 32) return null;
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!roomCode.test(claims.room) || !claims.identity || !claims.name || !Number.isFinite(claims.exp) || claims.exp < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

const server = http.createServer();
const io = new Server(server, { path: '/signal', cors: { origin, credentials: true } });

io.use((socket, next) => {
  const claims = claimsFor(socket.handshake.auth && socket.handshake.auth.token);
  if (!claims) return next(new Error('Unauthorized signaling connection'));
  socket.data.claims = claims;
  next();
});

io.on('connection', (socket) => {
  const claims = socket.data.claims;
  const room = `room:${claims.room}`;
  const peers = Array.from(io.sockets.adapter.rooms.get(room) || []).map((id) => {
    const peer = io.sockets.sockets.get(id);
    const value = peer.data.claims;
    return { socketId: id, identity: value.identity, name: value.name, canPublish: value.canPublish };
  });
  socket.join(room);
  socket.emit('peers', peers);
  socket.to(room).emit('peer-joined', { socketId: socket.id, identity: claims.identity, name: claims.name, canPublish: claims.canPublish });
  socket.on('signal', (payload) => {
    if (!payload || typeof payload.to !== 'string') return;
    const target = io.sockets.sockets.get(payload.to);
    if (target && target.rooms.has(room)) target.emit('signal', { from: socket.id, data: payload.data });
  });
  socket.on('disconnect', () => socket.to(room).emit('peer-left', { socketId: socket.id }));
});

module.exports = server;
