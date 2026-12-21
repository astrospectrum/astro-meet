// The gateway owns every session ID. Browsers can only subscribe to their room's host.
async function request(path, body, method = 'POST') {
  const app = process.env.CLOUDFLARE_SFU_APP_ID?.trim();
  const token = process.env.CLOUDFLARE_SFU_API_TOKEN?.trim();
  if (!app || !token) throw Error('Missing SFU configuration');
  const response = await fetch(
    'https://rtc.live.cloudflare.com/v1/apps/' + encodeURIComponent(app) + '/sessions/' + path,
    {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw Error('Cloudflare HTTP ' + response.status);
  const result = await response.json();
  if (result.errorCode || result.tracks?.some((t) => t.errorCode)) throw Error('Cloudflare track error');
  return result;
}

function join(socket, members) {
  const host = socket.data.claims.host;
  const publisher = () => members().find((p) => p.data.claims.host)?.data.publication;
  const notify = () => {
    for (const peer of members()) if (!peer.data.claims.host) peer.emit('sources', !!publisher());
  };
  let session,
    busy = false,
    revision = 0;
  async function close() {
    const old = session;
    session = undefined;
    if (old?.tracks?.length) {
      await request(
        old.id + '/tracks/close',
        { force: true, tracks: old.tracks.map(({ mid }) => ({ mid })) },
        'PUT',
      );
    }
  }
  socket.once('disconnect', () => {
    if (host) {
      socket.data.publication = undefined;
      notify();
    }
    void close().catch(() => console.warn('SFU cleanup failed'));
  });
  if (!host) {
    socket.emit('sources', !!publisher());
    socket.data.setAudio = async () => {
      // Replace the subscription with one containing only permitted tracks.
      revision++;
      await close();
      socket.emit('sources', !!publisher());
    };
  }
  socket.on('sfu', async (msg, ack) => {
    if (typeof ack !== 'function') return;
    if (busy || !socket.connected) return ack({ error: true });
    busy = true;
    try {
      const { action, description } = msg;
      if (action === 'ready' && host && session?.tracks && !socket.data.publication) {
        socket.data.publication = session;
        notify();
        return ack({ value: true });
      }
      if (action === 'answer' && !host && session?.pending && description?.type === 'answer') {
        const current = session;
        await request(
          current.id + '/renegotiate',
          { sessionDescription: { type: 'answer', sdp: description.sdp } },
          'PUT',
        );
        current.pending = false;
        return ack({ value: true });
      }
      const source = publisher();
      const version = revision;
      let tracks;
      if (action === 'publish' && host && !session && description?.type === 'offer') {
        if (!Array.isArray(msg.tracks) || msg.tracks.length !== 2) throw Error();
        tracks = ['audio', 'video'].map((trackName) => {
          const mid = msg.tracks.find((t) => t.kind === trackName)?.mid;
          if (typeof mid !== 'string' || !mid) throw Error();
          return { location: 'local', mid, trackName };
        });
      } else if (action === 'subscribe' && !host && source && session?.source !== source) {
        await close();
        tracks = ['audio', 'video']
          .filter((k) => k !== 'audio' || !socket.data.muted)
          .map((trackName) => ({ location: 'remote', sessionId: source.id, trackName }));
      } else throw Error();
      const { sessionId: id } = await request('new');
      if (!id || !socket.connected || revision !== version) throw Error();
      const current = (session = { id, source, pending: !host });
      const result = await request(id + '/tracks/new', {
        tracks,
        ...(host ? { sessionDescription: { type: 'offer', sdp: description.sdp } } : {}),
      });
      current.tracks = result.tracks;
      if (session !== current && current.tracks?.length) {
        await request(
          id + '/tracks/close',
          { force: true, tracks: current.tracks.map(({ mid }) => ({ mid })) },
          'PUT',
        );
        throw Error();
      }
      if (
        !socket.connected ||
        session !== current ||
        (!host && source !== publisher()) ||
        result.tracks?.length !== tracks.length ||
        result.sessionDescription?.type !== (host ? 'answer' : 'offer')
      ) {
        throw Error();
      }
      ack({ value: result.sessionDescription });
    } catch {
      ack({ error: true });
    } finally {
      busy = false;
    }
  });
}
module.exports = { join };
