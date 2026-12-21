// Run after the backend build. Install @roamhq/wrtc in backend/test as documented in README.md.
const rtc = require('@roamhq/wrtc');
Object.assign(globalThis, rtc);
const live = process.argv.includes('--live');
if (live && process.argv.includes('--standalone')) throw Error('Use local signaling for live tests');
if (live) require('dotenv').config({ path: require('node:path').join(__dirname, '../.env') });
const simulated = live ? null : require('./mock-sfu.cjs')(rtc);
Object.defineProperty(globalThis, 'navigator', {
  value: { userAgent: 'Mozilla/5.0 Chrome/95.0.4638.54 Safari/537.36' },
});
const { RTCVideoSource, RTCAudioSource, RTCVideoSink, RTCAudioSink } = rtc.nonstandard;
const { io } = require('../../frontend/node_modules/socket.io-client');
const { SignalingGateway } = require('../dist/rooms/signaling.gateway');
const { RoomsService } = require('../dist/rooms/rooms.service');
const { buildSync } = require('esbuild');
const assert = require('node:assert/strict');
const source = buildSync({
  entryPoints: [require.resolve('../../frontend/src/app/core/broadcast.ts')],
  bundle: true,
  platform: 'node',
  write: false,
}).outputFiles[0].text;
const client = new Function('module', 'require', source + '\nreturn module.exports;')({}, require);
process.env.SIGNALING_SECRET = require('crypto').randomBytes(32).toString('hex');
const rooms = new RoomsService({
  renewBroadcast: async () => true,
  findLiveByCode: async (code) => ({ code, host_id: 'host', type: 'broadcast' }),
});
const gateway = new SignalingGateway(rooms);
const standalone = process.argv.includes('--standalone');
const server = standalone ? require('../../signal/server.js') : require('http').createServer();
if (!standalone) gateway.attach(server, 'http://localhost:4200');
const video = new RTCVideoSource(),
  audio = new RTCAudioSource();
const local = new MediaStream([audio.createTrack(), video.createTrack()]);
const counts = [
  { audio: 0, video: 0 },
  { audio: 0, video: 0 },
];
const cleanup = [];
const sinks = [];
async function join(index) {
  const host = index === -1;
  const res = await rooms.joinRoom('test-room', host ? { id: 'host', name: 'Host' } : undefined);
  assert.equal(res.sfu, true);
  const socket = io('http://127.0.0.1:' + server.address().port, {
    autoConnect: false,
    forceNew: true,
    path: '/signal',
    transports: ['websocket'],
    auth: { token: res.signalingToken },
  });
  cleanup.push(
    client.broadcast(
      socket,
      host ? local : null,
      (stream) => {
        if (!stream || stream.getTracks().length !== 2) return;
        const a = new RTCAudioSink(stream.getAudioTracks()[0]);
        const v = new RTCVideoSink(stream.getVideoTracks()[0]);
        a.ondata = ({ samples }) => {
          if (samples.some((x) => Math.abs(x) > 100)) counts[index].audio++;
        };
        v.onframe = () => counts[index].video++;
        sinks.push(a, v);
      },
      (message) => {
        if (message) console.warn(message);
      },
      undefined, res.iceServers,
    ),
  );
}
function finish(code) {
  console.log('Received decoded samples / frames:', counts);
  sinks.forEach((s) => s.stop());
  cleanup.forEach((stop) => stop());
  local.getTracks().forEach((t) => t.stop());
  gateway.onModuleDestroy();
  server.close();
  process.exit(code);
}
server.listen(0, '127.0.0.1', async () => {
  await join(0);
  await join(-1);
  setTimeout(() => join(1), 1500);
  let n = 0;
  setInterval(() => {
    audio.onData({
      samples: Int16Array.from({ length: 480 }, (_, i) => Math.sin((i * Math.PI) / 60) * 5000),
      sampleRate: 48000,
      bitsPerSample: 16,
      channelCount: 1,
      numberOfFrames: 480,
    });
    if (++n % 4 === 0) video.onFrame({ width: 160, height: 120, data: Buffer.alloc(28800, n % 255) });
    if (counts.every((x) => x.audio > 10 && x.video > 5)) {
      if (simulated) assert.equal(simulated.publications.size, 2);
      if (simulated) assert.equal(simulated.sessions.size, 3);
      finish(0);
    }
  }, 10);
  setTimeout(() => finish(1), live ? 35000 : 15000);
});
