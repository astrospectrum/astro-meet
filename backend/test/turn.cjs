const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RoomsService } = require('../dist/rooms/rooms.service');

process.env.SIGNALING_SECRET = require('node:crypto').randomBytes(32).toString('hex');
delete process.env.CLOUDFLARE_TURN_KEY_ID;
delete process.env.CLOUDFLARE_TURN_API_TOKEN;
const host = { id: 'host', name: 'Host' };
let saved;
const rooms = new RoomsService({
  createRoom: async input => (saved = { ...input, host_name: host.name, is_live: true }),
  findLiveByCode: async () => saved,
});

test('TURN issuance and fallback through room API', async t => {
  const stun = { urls: ['stun:stun.cloudflare.com:3478'] };
  const turn = { urls: ['turns:turn.cloudflare.com:443?transport=tcp'], username: 'temp', credential: 'short' };
  const request = t.mock.method(global, 'fetch', async () =>
    Response.json({ iceServers: [stun, { ...turn, extra: 'private-value' }] }, { status: 201 }));
  const fallback = [{ urls: 'stun:stun.cloudflare.com:3478' }];
  assert.deepEqual((await rooms.createCall(host)).iceServers, fallback);
  assert.equal(request.mock.callCount(), 0);
  process.env.CLOUDFLARE_TURN_KEY_ID = 'key-id';
  process.env.CLOUDFLARE_TURN_API_TOKEN = 'private-value';
  const broadcast = await rooms.createBroadcast(host, 'Test');
  const viewer = await rooms.joinRoom(broadcast.room.code);
  const call = await rooms.createCall(host);
  for (const result of [broadcast, viewer, call]) {
    assert.deepEqual(result.iceServers, [stun, turn]);
    assert(!JSON.stringify(result).includes('private-value'));
  }
  assert.equal(request.mock.callCount(), 3);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, 'https://rtc.live.cloudflare.com/v1/turn/keys/key-id/credentials/generate-ice-servers');
  assert.equal(options.headers.Authorization, 'Bearer private-value');
  assert.equal(options.method, 'POST');
  assert.equal(JSON.parse(options.body).ttl, 3600);

  const warn = t.mock.method(console, 'warn', () => {});
  for (const failure of [
    async () => new Response(null, { status: 401 }),
    async () => Response.json({ iceServers: [{ urls: 'turn:broken' }] }),
    async () => { throw Error('private-value'); },
  ]) {
    request.mock.mockImplementation(failure);
    assert.deepEqual((await rooms.joinRoom(call.room.code, host)).iceServers, fallback);
  }
  assert.equal(warn.mock.callCount(), 3);
  for (const entry of warn.mock.calls) assert(!JSON.stringify(entry.arguments).includes('private-value'));
});
