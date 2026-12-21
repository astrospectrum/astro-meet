// Run after compiling the backend. No database, sockets, or .env required.
const assert = require('node:assert/strict');
const { validateSignalingToken } = require('../../signal/rooms');
const { test } = require('node:test');
const { RoomsService } = require('../dist/rooms/rooms.service');

process.env.SIGNALING_SECRET = require('node:crypto').randomBytes(32).toString('hex');

const cloud = { CLOUDFLARE_SFU_APP_ID: 'test', CLOUDFLARE_SFU_API_TOKEN: 'test-secret' };
delete process.env.CLOUDFLARE_TURN_KEY_ID;
delete process.env.CLOUDFLARE_TURN_API_TOKEN;
const cases = [
  ['Local with Cloudflare', cloud, true],
  ['Vercel with Cloudflare', { VERCEL: '1', ...cloud }, true],
  ['No credentials', {}, false],
  ['Vercel with no credentials', { VERCEL: '1' }, false],
];

for (const [name, env, expected] of cases) {
  test(name, async () => {
    for (const key of ['VERCEL', 'CLOUDFLARE_SFU_API_TOKEN', 'CLOUDFLARE_SFU_APP_ID', 'NODE_ENV']) {
      delete process.env[key];
    }
    Object.assign(process.env, env);
    const host = { id: 'host', name: 'Presenter' };
    let saved;
    const service = new RoomsService({
      createRoom: async (input) => (saved = { ...input, is_live: true, host_name: host.name }),
      findLiveByCode: async () => saved,
      endRoomByCode: async () => { saved.is_live = false; },
    });
    function check(response, sfu, owner, publisher) {
      const token = validateSignalingToken(response.signalingToken, process.env.SIGNALING_SECRET);
      assert.equal(response.sfu, sfu);
      assert.equal(response.host, owner);
      assert(!JSON.stringify(response).includes('test-secret'));
      assert.equal(token.sfu, sfu);
      assert.equal(token.host, owner);
      assert.equal(token.canPublish, publisher);
      assert.equal(token.room, response.room.code);
    }
    const broadcast = await service.createBroadcast(host, 'Demo');
    check(broadcast, expected, true, true);
    check(await service.joinRoom(broadcast.room.code), expected, false, false);
    check(await service.joinRoom(broadcast.room.code, host), expected, true, true);

    const call = await service.createCall(host);
    check(call, false, true, true);
    const { code } = call.room;
    const peer = { id: 'peer', name: 'Guest' };
    const rejoined = await service.joinRoom(code, host, call.callHostKey);
    check(rejoined, false, true, true);
    assert.equal(rejoined.callHostKey, undefined);
    const otherTab = await service.joinRoom(code, host);
    check(otherTab, false, false, true);
    assert.equal(otherTab.callHostKey, undefined);
    for (const [user, key] of [[host, undefined], [host, 'x'.repeat(43)], [peer, call.callHostKey], [peer, undefined]]) {
      check(await service.joinRoom(code, user, key), false, false, true);
      await assert.rejects(service.endRoom(code, user, key), { status: 403 });
      assert(saved.is_live);
    }
    await assert.rejects(service.joinRoom(code), /Sign in required/);
    await service.endRoom(code, host, call.callHostKey);
    assert.equal(saved.is_live, false);
  });
}
