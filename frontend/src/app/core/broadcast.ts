import type { Socket } from 'socket.io-client';

// Cloudflare's HTTP API exchanges complete descriptions instead of trickled candidates.
async function localDescription(pc: RTCPeerConnection, description: RTCSessionDescriptionInit) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== 'complete')
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', check);
        resolve();
      };
      const check = () => {
        if (pc.iceGatheringState === 'complete') done();
      };
      const timer = setTimeout(done, 3000);
      pc.addEventListener('icegatheringstatechange', check);
      check();
    });
  return pc.localDescription!;
}

export function broadcast(
  socket: Socket,
  stream: MediaStream | null,
  show: (media: MediaStream | null) => void,
  status: (message: string | null) => void,
  state: (label: string) => void = () => {},
  iceServers: RTCIceServer[] = [],
) {
  let current: RTCPeerConnection | undefined;
  let desired = stream?.getVideoTracks()[0];
  let video: RTCRtpSender | undefined;
  let generation = 0;
  let pending = Promise.resolve();
  function cleanup() {
    generation++;
    current?.close();
    current = undefined;
    video = undefined;
    show(null);
  }
  async function negotiate() {
    const pc = (current = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' }));
    const rpc = async (action: string, fields = {}) => {
      if (pc !== current) throw Error();
      const result = await socket.timeout(24000).emitWithAck('sfu', { action, ...fields });
      if (pc !== current || !result?.value) throw Error();
      return result.value;
    };
    const fail = () => {
      if (current === pc) status('Cloudflare broadcast connection failed. Rejoin to retry.');
    };
    pc.onconnectionstatechange = () => {
      if (current !== pc) return;
      if (pc.connectionState === 'failed') fail();
      if (pc.connectionState === 'disconnected') state('Reconnecting media…');
      if (pc.connectionState === 'connected') {
        status(null);
        state(stream ? 'Live' : 'Watching live');
      }
    };
    try {
      if (stream) {
        const senders = stream.getTracks().map((track) => {
          const transceiver = pc.addTransceiver(track.kind === 'video' ? (desired ?? track) : track, {
            direction: 'sendonly',
            sendEncodings: track.kind === 'video' ? [{ maxBitrate: 2500000 }] : undefined,
          });
          if (track.kind === 'video') video = transceiver.sender;
          return transceiver;
        });
        const description = await localDescription(pc, await pc.createOffer());
        const tracks = senders.map((t) => ({ kind: t.sender.track!.kind, mid: t.mid }));
        const answer = await rpc('publish', { description, tracks });
        let announced = false;
        const announce = () => {
          if (!announced && pc.connectionState === 'connected') {
            announced = true;
            void rpc('ready').catch(fail);
          }
        };
        pc.addEventListener('connectionstatechange', announce);
        await pc.setRemoteDescription(answer);
        announce();
      } else {
        const media = new MediaStream();
        pc.ontrack = ({ track }) => {
          if (current !== pc) return;
          media.addTrack(track);
          show(media);
        };
        await pc.setRemoteDescription(await rpc('subscribe'));
        const description = await localDescription(pc, await pc.createAnswer());
        await rpc('answer', { description });
      }
    } catch {
      fail();
    }
  }
  function start(available: boolean) {
    cleanup();
    status(null);
    state(stream ? 'Starting broadcast…' : available ? 'Connecting…' : 'Waiting for host');
    const version = generation;
    if (available)
      pending = pending.then(async () => {
        if (version === generation) await negotiate();
      });
  }
  socket.on('connect', () => start(!!stream));
  if (!stream) socket.on('sources', start);
  socket.on('disconnect', () => {
    cleanup();
    status('Broadcast disconnected. Waiting for reconnection…');
  });
  socket.on('connect_error', (error) => status('Signaling failed: ' + error.message));
  socket.connect();
  return Object.assign(
    () => {
      socket.removeAllListeners();
      cleanup();
      socket.disconnect();
    },
    {
      stats: () => current?.getStats(),
      async refreshIce(servers: RTCIceServer[]) {
        iceServers = servers;
        if (current) current.setConfiguration({ ...current.getConfiguration(), iceServers });
      },
      async replaceVideo(track: MediaStreamTrack) {
        desired = track;
        await video?.replaceTrack(track);
      },
    },
  );
}
