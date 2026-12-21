const crypto = require('node:crypto');
const http = require('node:http');
const { Server } = require('socket.io');

const secret = process.env.SIGNALING_SECRET || '';
const origin = (process.env.FRONTEND_URL || '').replace(/\/+$/, '') || false;
const server = http.createServer();
const io = new Server(server, { path: '/signal', cors: { origin, credentials: true } });

async function presence(room, id, joined) {
  const time = Date.now();
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`presence:${room}:${id}:${joined}:${time}`)
    .digest('base64url');
  const response = await fetch(origin + '/api/rooms/' + room + '/presence', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ id, joined, time, signature }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error('Room unavailable');
  return (await response.json()).changed;
}

async function broadcastLive(room) {
  const response = await fetch(origin + '/api/rooms/' + room + '/live', {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error('Room unavailable');
  return (await response.json()).live;
}

// Vercel runs signaling separately, so room operations cross the HTTP boundary.
require('./rooms').attach(io, {
  presence,
  renewBroadcast: (room, socketId) => presence(room, socketId, 'broadcast'),
  isLive: broadcastLive,
});
module.exports = server;
