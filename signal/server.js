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
  if (Buffer.byteLength(signature) !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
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

async function presence(room, id, joined) {
  const time = Date.now();
  const signature = crypto.createHmac('sha256', secret)
    .update(`presence:${room}:${id}:${joined}:${time}`).digest('base64url');
  const response = await fetch(origin + '/api/rooms/' + room + '/presence', {
    method: 'POST', headers: {origin, 'content-type': 'application/json'},
    body: JSON.stringify({id, joined, time, signature}), signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error('Room unavailable');
  return (await response.json()).changed;
}

async function broadcastLive(room) {
  const response = await fetch(origin + '/api/rooms/' + room + '/live', { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw Error('Room unavailable');
  return (await response.json()).live;
}

io.use((socket, next) => {
  const claims = claimsFor(socket.handshake.auth && socket.handshake.auth.token);
  if (!claims || claims.sfu || !['call','broadcast'].includes(claims.type) || typeof claims.host !== 'boolean') return next(new Error('Unauthorized signaling connection'));
  socket.data.claims = claims;
  if (claims.type === 'call') {
    const id = socket.id;
    const leave = () => {
      void presence(claims.room, id, false).catch(() => console.warn('Could not release call membership'));
    };
    presence(claims.room, id, true).then(joined => {
      if (!joined) return next(new Error('Room ended'));
      if (socket.conn.readyState !== 'open') return leave();
      socket.once('disconnect', leave);
      next();
    }).catch(() => next(new Error('Room unavailable')));
    return;
  }
  broadcastLive(claims.room)
    .then(live => next(live ? undefined : new Error('Room ended')))
    .catch(() => next(new Error('Room unavailable')));
});

io.on('connection', (socket) => {
  const claims = socket.data.claims;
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
          if (!await presence(room, socket.id, 'broadcast') && socket.connected) end();
        } catch {
          console.warn('Could not refresh broadcast presence');
        }
      };
      void heartbeat();
      const timer = setInterval(heartbeat, 10_000);
      socket.once('disconnect', () => {
        clearInterval(timer);
        // Viewers cannot keep a broadcast alive. Allow a host to reconnect.
        setTimeout(async () => {
          if (!members().length || members().some(peer => peer.data.claims.host)) return;
          try {
            if (!await broadcastLive(room)) end();
          } catch {
            console.warn('Could not check broadcast expiry');
          }
        }, 31_000).unref();
      });
    }
    // Relay only a publisher's own speaking state. Clients expire missed stops.
    let lastStart = 0;
    let speaking = false;
    socket.on('speaking', active => {
      if (!socket.connected || !claims.canPublish || typeof active !== 'boolean') return;
      if (active) {
        if (socket.data.muted || Date.now() - lastStart < 250) return;
        lastStart = Date.now();
      } else if (!speaking) return;
      speaking = active;
      socket.to(channel).emit('speaker', { id: sfu ? 'host' : socket.id, active });
    });
    let recent = [];
    socket.on('social', payload => {
      if (!socket.connected || !payload || typeof payload.text !== 'string') return;
      const text = payload.text.trim();
      const reaction = payload.kind === 'reaction';
      if (!text || text.length > 400 || (!reaction && payload.kind !== 'chat')) return;
      if (reaction && !['❤️','👏','🔥','😂','👍','🎉'].includes(text)) return;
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
      if (speaking) socket.to(channel).emit('speaker', { id: sfu ? 'host' : socket.id, active: false });
      roster();
      if (!sfu) socket.to(channel).emit('peer-left', { socketId: socket.id });
    });
    socket.on('host-control', (command, ack) => {
      if (!host || !command || !socket.connected) return;
      if (command.action === 'end') {
        socket.to(channel).emit('ended');
        socket.to(channel).disconnectSockets(true);
        if (typeof ack === 'function') ack();
        return;
      }
      const peer = io.sockets.sockets.get(command.target);
      if (!peer?.rooms.has(channel) || peer.data.claims.host) return;
      if (command.action === 'remove') {
        peer.emit('removed');
        peer.disconnect(true);
      } else if (command.action === 'mute' && type === 'call') {
        peer.data.muted = true;
        peer.emit('mute-mic');
        roster();
      } else if (type === 'broadcast' && command.action === 'audio' && typeof command.muted === 'boolean') {
        peer.data.muted = command.muted;
        peer.emit('viewer-audio', command.muted);
        roster();
      }
    });
    socket.on('mic', muted => {
      if (type !== 'call' || typeof muted !== 'boolean') return;
      socket.data.muted = muted;
      roster();
    });
    const visible = others.filter(p => type === 'call' || host || p.data.claims.host);
    socket.emit('peers', visible.map(info));
    for (const p of visible) p.emit('peer-joined', info(socket));
    socket.on('signal', payload => {
      const peer = io.sockets.sockets.get(payload?.to);
      if (!peer?.rooms.has(channel) || peer === socket) return;
      if (type === 'broadcast' && !host && (!peer.data.claims.host || payload.data?.type === 'offer')) return;
      peer.emit('signal', { from: socket.id, name: claims.name, data: payload.data });
    });
});

module.exports = server;
