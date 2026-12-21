// Exercise Cloudflare's session API shape with real loopback PeerConnections.
// Only for tests. No outbound HTTP or Cloudflare credentials.
module.exports = function simulate(rtc) {
  process.env.CLOUDFLARE_SFU_APP_ID = 'test-app';
  process.env.CLOUDFLARE_SFU_API_TOKEN = 'test-token';
  delete process.env.CLOUDFLARE_TURN_KEY_ID;
  delete process.env.CLOUDFLARE_TURN_API_TOKEN;
  process.env.FRONTEND_URL = 'http://localhost:4200';
  const sessions = new Map();
  const publications = new Map();
  global.fetch = async (url, options) => {
    if (url.startsWith('http://localhost:4200/api/rooms/'))
      return Response.json({ live: true, changed: true });
    const prefix = 'https://rtc.live.cloudflare.com/v1/apps/test-app/sessions/';
    if (!url.startsWith(prefix) || options.headers.Authorization !== 'Bearer test-token')
      throw Error('Unexpected request');
    const [id, operation] = url.slice(prefix.length).split('/');
    if (id === 'new') {
      if (options.body !== undefined) throw Error('Expected empty body');
      const sessionId = String(sessions.size + 1);
      sessions.set(sessionId, new rtc.RTCPeerConnection());
      return Response.json({ sessionId });
    }
    const pc = sessions.get(id);
    const { sessionDescription, tracks, force } = JSON.parse(options.body);
    if (force) {
      pc.close();
      return Response.json({ tracks });
    }
    if (operation === 'renegotiate') {
      await pc.setRemoteDescription(sessionDescription);
      return Response.json({});
    }
    if (sessionDescription) {
      await pc.setRemoteDescription(sessionDescription);
      for (const t of tracks) {
        const source = pc.getTransceivers().find((x) => x.mid === t.mid);
        publications.set(id + t.trackName, source.receiver.track);
      }
      await pc.setLocalDescription(await pc.createAnswer());
    } else {
      for (const t of tracks)
        pc.addTransceiver(publications.get(t.sessionId + t.trackName), { direction: 'sendonly' });
      await pc.setLocalDescription(await pc.createOffer());
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
    return Response.json({
      sessionDescription: pc.localDescription,
      tracks: tracks.map((t, i) => ({ ...t, mid: pc.getTransceivers()[i].mid })),
    });
  };
  return { sessions, publications };
};
