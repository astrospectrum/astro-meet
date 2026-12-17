import { Device, types } from 'mediasoup-client';
import type { Socket } from 'socket.io-client';

interface Open {
  caps: types.RtpCapabilities;
  options: types.TransportOptions;
  sources: string[];
}

export function broadcast(socket: Socket, stream: MediaStream | null,
  show: (media: MediaStream | null) => void, status: (message: string | null) => void,
  state: (label: string) => void = () => {}, iceServers: RTCIceServer[] = []) {
  let video: types.Producer | undefined;
  let desired = stream?.getVideoTracks()[0];
  let current: types.Transport | undefined;
  let cleanup = () => {};
  socket.on('connect', () => {
    const device = new Device();
    let active = true;
    let transport: types.Transport | undefined;
    let wanted: string[] | undefined;
    const consumers = new Map<string, types.Consumer>();
    const fail = () => {
      if (active) status('Broadcast connection failed. Rejoin the room to retry.');
    };
    status(null);
    state(stream ? 'Starting broadcast…' : 'Waiting for host');
    async function rpc<T>(action: string, fields = {}): Promise<T> {
      if (!active) throw Error('Disconnected');
      const result = await socket.timeout(15000).emitWithAck('sfu', { action, ...fields });
      if (!active || result.error) throw Error(result.error || 'Disconnected');
      return result.value;
    }

    const update = () => {
      const tracks = [...consumers.values()].map(c => c.track);
      if (!tracks.length) state('Waiting for host');
      else if (transport?.connectionState === 'connected') state('Watching live');
      show(tracks.length ? new MediaStream(tracks) : null);
    };
    async function reconcile() {
      if (!transport || stream || !wanted) return;
      for (const [id, c] of consumers) {
        if (!wanted.includes(id)) {
          c.close();
          consumers.delete(id);
          update();
        }
      }
      for (const producerId of wanted) {
        if (consumers.has(producerId)) continue;
        const options = await rpc<types.ConsumerOptions>('subscribe',
          { producerId, caps: device.rtpCapabilities });
        const c = await transport.consume(options);
        if (!active || !wanted.includes(producerId)) { c.close(); continue; }
        consumers.set(producerId, c);
        update();
        await rpc('resume', { producerId });
      }
    }
    let pending = Promise.resolve();
    function sources(ids: string[]) {
      wanted = ids;
      pending = pending.then(reconcile).catch(fail);
    }
    socket.on('sources', sources);
    cleanup = () => {
      active = false;
      video = undefined;
      socket.off('sources', sources);
      current = undefined;
      transport?.close();
      show(null);
    };

    async function start() {
      const result = await rpc<Open>('open');
      await device.load({ routerRtpCapabilities: result.caps });
      if (!active) return;
      result.options.iceServers = iceServers;
      transport = stream ? device.createSendTransport(result.options) : device.createRecvTransport(result.options);
      current = transport;
      transport.on('connect', ({dtlsParameters}, done, reject) => {
        rpc('connect', {dtlsParameters}).then(() => done(), reject);
      });
      transport.on('connectionstatechange', phase => {
        if (!active) return;
        if (phase === 'failed') fail();
        state(phase === 'connected' ? (stream ? 'Live' : 'Watching live') : phase === 'disconnected' ? 'Reconnecting media…' : 'Media ' + phase);
      });
      if (!stream) { sources(wanted ?? result.sources); return; }
      transport.on('produce', ({kind, rtpParameters}, done, reject) => {
        rpc<{id: string}>('publish', {kind, rtpParameters}).then(done, reject);
      });
      for (const track of stream.getTracks()) {
        const producer = await transport.produce({ track: track.kind === 'video' ? desired! : track, stopTracks: false,
          encodings: track.kind === 'video' ? [{maxBitrate: 2500000}] : undefined });
        if (active && track.kind === "video") {
          video = producer;
          if (desired && desired !== producer.track) await producer.replaceTrack({track: desired});
        }
      }
    }
    void start().catch(fail);
  });
  socket.on('disconnect', () => {
    cleanup();
    status('Broadcast disconnected. Waiting for reconnection…');
  });
  socket.on('sfu-error', message => {
    socket.off('disconnect');
    cleanup();
    status(message);
  });
  socket.on('connect_error', fail => status('Signaling failed: ' + fail.message));
  socket.connect();
  const stop = () => {
    socket.removeAllListeners();
    cleanup();
    socket.disconnect();
  };
  return Object.assign(stop, {
    stats: () => current?.getStats(),
    async refreshIce(servers: RTCIceServer[]) {
      await current?.updateIceServers({iceServers: servers});
    },
    async replaceVideo(track: MediaStreamTrack) {
      desired = track;
      if (video) await video.replaceTrack({track});
    },
  });
}
