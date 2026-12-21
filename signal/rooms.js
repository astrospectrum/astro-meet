const crypto = require('node:crypto');
const ROOM_CODE_REGEX = /^[a-z0-9]{4}-[a-z0-9]{4}$/;

function validateSignalingToken(token, secret) {
  if (typeof token !== 'string' || !secret || secret.length < 32) return null;
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (
    Buffer.byteLength(signature) !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  )
    return null;
  try {
    const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (
      !['call', 'broadcast'].includes(claims.type) ||
      typeof claims.host !== 'boolean' ||
      // Older tokens granted host to every tab sharing the creator's login.
      (claims.type === 'call' && claims.host && claims.callCreator !== true) ||
      typeof claims.sfu !== 'boolean' ||
      (claims.sfu && claims.type !== 'broadcast') ||
      claims.canPublish !== (claims.type === 'call' || claims.host) ||
      !ROOM_CODE_REGEX.test(claims.room) ||
      !claims.identity ||
      !claims.name ||
      !Number.isFinite(claims.exp) ||
      claims.exp < Date.now()
    )
      return null;
    return claims;
  } catch {
    return null;
  }
}

function end(io, code) {
  const channel = 'room:' + code;
  io.to(channel).emit('ended');
  io.in(channel).disconnectSockets(true);
}

// Nest supplies RoomsService directly. On Vercel, server.js supplies an HTTP adapter.
function attach(io, rooms) {
  const gateway = new RoomGateway(io, rooms);
  io.use(async (socket, next) => {
    const claims = validateSignalingToken(socket.handshake.auth?.token, process.env.SIGNALING_SECRET);
    if (!claims) return next(new Error('Unauthorized signaling connection'));
    socket.data.claims = claims;
    const { room, type } = claims;
    const id = socket.id;
    try {
      if (type === 'call') {
        const leave = () =>
          void rooms.presence(room, id, false).catch(() => console.warn('Could not release call membership'));
        if (!(await rooms.presence(room, id, true))) return next(new Error('Room ended'));
        if (socket.conn.readyState !== 'open') return leave();
        socket.once('disconnect', leave);
      } else if (!(await rooms.isLive(room))) return next(new Error('Room ended'));
    } catch {
      return next(new Error('Room unavailable'));
    }
    next();
  });
  io.on('connection', (socket) => gateway.connect(socket));
}

class RoomGateway {
  constructor(io, rooms) {
    this.io = io;
    this.rooms = rooms;
  }
  connect(socket) {
    const claims = socket.data.claims;
    const io = this.io;
    const { room, type, host, sfu } = claims;
    const channel = 'room:' + room;
    const members = () =>
      [...(io.sockets.adapter.rooms.get(channel) ?? [])]
        .map((id) => io.sockets.sockets.get(id))
        .filter((peer) => !!peer);
    const others = members();
    if (type === 'call' && others.length >= 4) {
      socket.emit('room-full', { limit: 4 });
      socket.disconnect(true);
      return;
    }
    if (type === 'broadcast' && host && others.some((p) => p.data.claims.host)) {
      socket.emit('rejected', 'This account is already broadcasting. Watch in a private window.');
      socket.disconnect(true);
      return;
    }
    const roster = () => {
      const all = members();
      const guests = all.filter((peer) => !peer.data.claims.host);
      io.to(channel).emit('audience', type === 'call' ? all.length : guests.length);
      const owners = all.filter((peer) => peer.data.claims.host);
      if (!owners.length) return;
      const list = guests.map((peer) => ({
        id: peer.id,
        name: peer.data.claims.name,
        muted: !!peer.data.muted,
      }));
      for (const owner of owners) owner.emit('participant-list', list);
    };
    socket.join(channel);

    if (type === 'broadcast' && host) this.watchHost(socket, room, members);
    this.bindActivity(socket, channel, claims);
    this.bindModeration(socket, channel, claims, roster);
    roster();
    socket.on('disconnect', () => {
      roster();
      if (!sfu) socket.to(channel).emit('peer-left', { socketId: socket.id });
    });

    if (sfu) {
      // Both local development and the Vercel signal service use this adapter.
      require('./cloudflare').join(socket, members);
    } else {
      this.connectPeers(socket, channel, claims, others);
    }
  }

  watchHost(socket, room, members) {
    const heartbeat = async () => {
      try {
        if (!(await this.rooms.renewBroadcast(room, socket.id)) && socket.connected) end(this.io, room);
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
        if (!members().length || members().some((peer) => peer.data.claims.host)) return;
        try {
          if (!(await this.rooms.isLive(room))) end(this.io, room);
        } catch {
          console.warn('Could not check broadcast expiry');
        }
      }, 31_000).unref();
    });
  }

  bindActivity(socket, channel, claims) {
    const io = this.io;
    const { sfu, host } = claims;
    // Relay only a publisher's own speaking state. Clients expire missed stops.
    let lastStart = 0;
    let speaking = false;
    socket.on('speaking', (active) => {
      if (!socket.connected || !claims.canPublish || typeof active !== 'boolean') return;
      if (active) {
        if (socket.data.muted || Date.now() - lastStart < 250) return;
        lastStart = Date.now();
      } else if (!speaking) return;
      speaking = active;
      socket.to(channel).emit('speaker', { id: sfu ? 'host' : socket.id, active });
    });

    socket.on('disconnect', () => {
      if (speaking) socket.to(channel).emit('speaker', { id: sfu ? 'host' : socket.id, active: false });
    });
    let recent = [];
    socket.on('social', (payload) => {
      if (!socket.connected || !payload || typeof payload.text !== 'string') return;
      const text = payload.text.trim();
      const reaction = payload.kind === 'reaction';
      if (!text || text.length > 400 || (!reaction && payload.kind !== 'chat')) return;
      if (reaction && !['❤️', '👏', '🔥', '😂', '👍', '🎉'].includes(text)) return;
      const now = Date.now();
      recent = recent.filter((time) => now - time < 4000);
      if (recent.length >= 6) {
        socket.emit('social-limit');
        return;
      }
      recent.push(now);
      io.to(channel).emit('social', {
        id: socket.id + '-' + now + '-' + recent.length,
        sender: socket.id,
        name: claims.name,
        host,
        text,
        kind: payload.kind,
        time: now,
      });
    });
  }

  bindModeration(socket, channel, claims, roster) {
    const io = this.io;
    const { host, type, sfu } = claims;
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
        if (sfu) void peer.data.setAudio(command.muted).catch(() => socket.emit('control-error'));
        peer.emit('viewer-audio', command.muted);
        roster();
      }
    });
    socket.on('mic', (muted) => {
      if (type !== 'call' || typeof muted !== 'boolean') return;
      socket.data.muted = muted;
      roster();
    });
  }

  connectPeers(socket, channel, claims, others) {
    const io = this.io;
    const { type, host } = claims;
    const info = (p) => ({
      socketId: p.id,
      name: p.data.claims.name,
      canPublish: p.data.claims.canPublish,
    });
    const visible = others.filter((p) => type === 'call' || host || p.data.claims.host);
    socket.emit('peers', visible.map(info));
    for (const p of visible) p.emit('peer-joined', info(socket));
    socket.on('signal', (payload) => {
      const peer = io.sockets.sockets.get(payload?.to);
      if (!peer?.rooms.has(channel) || peer === socket) return;
      if (type === 'broadcast' && !host && (!peer.data.claims.host || payload.data?.type === 'offer')) return;
      peer.emit('signal', { from: socket.id, name: claims.name, data: payload.data });
    });
  }
}

module.exports = { attach, end, validateSignalingToken };
