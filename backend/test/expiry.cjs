// After building the backend, install @electric-sql/pglite in backend/test.
// Never connects to DATABASE_URL.
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');
const { PGlite } = require('@electric-sql/pglite');
const { Kysely, PostgresDialect } = require('kysely');
const { io } = require('../../frontend/node_modules/socket.io-client');
const { RoomsRepo } = require('../dist/rooms/rooms.repo');
const { RoomsService } = require('../dist/rooms/rooms.service');
const { SignalingGateway } = require('../dist/rooms/signaling.gateway');

process.env.SIGNALING_SECRET = require('node:crypto').randomBytes(32).toString('hex');
process.env.NODE_ENV = 'production';

delete process.env.CLOUDFLARE_SFU_APP_ID;
delete process.env.CLOUDFLARE_SFU_API_TOKEN;
delete process.env.CLOUDFLARE_TURN_KEY_ID;
delete process.env.CLOUDFLARE_TURN_API_TOKEN;
async function run() {
  const pg = new PGlite();
  const client = {
    async query(query, params) {
      const result = await pg.query(query, params);
      return { rows: result.rows, rowCount: result.affectedRows, command: query.trim().split(/\s/)[0].toUpperCase() };
    },
    release() {},
  };
  const pool = { connect: async () => client, end: () => pg.close() };
  const db = new Kysely({ dialect: new PostgresDialect({ pool }) });
  const repo = new RoomsRepo(db);
  const rooms = new RoomsService(repo);
  const gateway = new SignalingGateway(rooms);
  const servers = [], sockets = [];
  async function listen(server) {
    servers.push(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
  }
  try {
    await require('../dist/db/migrations/001_init').up(db);
    await require('../dist/db/migrations/002_call_expiry').up(db);
    // Only Google's network verification is mocked. Profiles and sessions use real SQL.
    const { AuthRepo } = require('../dist/auth/auth.repo');
    const { AuthService } = require('../dist/auth/auth.service');
    process.env.GOOGLE_CLIENT_ID = 'example';
    const auth = new AuthService(new AuthRepo(db));
    auth.oauthClient.verifyIdToken = async () => ({
      getPayload: () => ({ sub:'1', email:'test@example.org', name:'Test' }),
    });
    const first = await auth.verifyGoogleAndCreateSession('example');
    const { user, rawToken } = await auth.verifyGoogleAndCreateSession('example');
    assert.equal(first.user.id, user.id);
    await auth.logout(first.rawToken);
    assert.equal(await auth.getUserBySessionToken(first.rawToken), null);
    assert.deepEqual(await auth.getUserBySessionToken(rawToken), user);
    const create = code => repo.createRoom({ code, type: 'broadcast', host_id: user.id, title: null });
    await create('old1-test');
    await pg.exec("update rooms set created_at=now()-interval '7 days', call_expires_at=null");
    assert.equal(await rooms.isLive('old1-test'), false);
    assert.equal(await rooms.renewBroadcast('old1-test'), false);
    await assert.rejects(rooms.joinRoom('old1-test'), /ended/);
    await create('live-test');
    assert.deepEqual((await repo.listLiveBroadcasts(10, 0)).map(room => room.code), ['live-test']);
    await repo.endRoomByCode('live-test');
    assert.equal((await pg.query("select is_live from rooms where code='old1-test'")).rows[0].is_live, false);
    const call = await rooms.createCall(user);
    await rooms.presence(call.room.code, 'peer', true);
    assert(await rooms.isLive(call.room.code));

    const api = http.createServer(async (req, res) => {
      const code = req.url.split('/')[3];
      let data = '';
      for await (const chunk of req) data += chunk;
      res.end(JSON.stringify(data ? await rooms.signedPresence(code, JSON.parse(data)) : { live: await rooms.isLive(code) }));
    });
    process.env.FRONTEND_URL = await listen(api);
    const embedded = http.createServer();
    gateway.attach(embedded, process.env.FRONTEND_URL);
    const urls = [await listen(embedded), await listen(require('../../signal/server.js'))];
    await Promise.all(urls.map(async (url, index) => {
      const code = 'new' + index + '-test';
      await create(code);
      async function join(identity, roomCode = code, key) {
        const token = (await rooms.joinRoom(roomCode, identity, key)).signalingToken;
        const socket = io(url, { path: '/signal', transports: ['websocket'], auth: {token}, reconnection: false });
        sockets.push(socket);
        await Promise.race([once(socket, 'connect'), once(socket, 'connect_error').then(([e]) => { throw e; })]);
        return socket;
      }
      const meeting = await rooms.createCall(user);
      const owner = await join(user, meeting.room.code, meeting.callHostKey);
      const participant = await join(user, meeting.room.code);
      const received = once(owner, 'social', {signal: AbortSignal.timeout(3000)});
      participant.emit('host-control', {action:'end'});
      participant.emit('social', {kind:'chat', text:'Still here'});
      assert.equal((await received)[0].host, false);
      assert(await rooms.isLive(meeting.room.code));
      const closed = once(participant, 'ended', {signal: AbortSignal.timeout(3000)});
      await rooms.endRoom(meeting.room.code, user, meeting.callHostKey);
      owner.emit('host-control', {action:'end'});
      await closed;
      owner.disconnect();
      console.log(code, 'call host permissions passed');

      const host = await join(user);
      await wait(500);
      host.disconnect();
      const returning = await join(user);
      await wait(500);
      await pg.query("update rooms set call_expires_at=now()+interval '13 seconds' where code=$1", [code]);
      await wait(14000);
      assert(await rooms.isLive(code), 'host alone keeps the room live');
      const viewer = await join();
      const chat = once(viewer, 'social', { signal: AbortSignal.timeout(3000) });
      returning.emit('social', {kind:'chat', text:'Hello'});
      assert.equal((await chat)[0].host, true);
      const muted = once(viewer, 'viewer-audio', { signal: AbortSignal.timeout(3000) });
      returning.emit('host-control', {action:'audio', target:viewer.id, muted:true});
      assert.deepEqual(await muted, [true]);
      const ended = once(viewer, 'ended', { signal: AbortSignal.timeout(36000) });
      returning.disconnect();
      await ended;
      assert.equal(await rooms.isLive(code), false);
      assert.equal(await repo.renewBroadcast(code), false);
      console.log(code, 'reconnect, heartbeat and expiration passed');
    }));
    assert.deepEqual(await repo.listLiveBroadcasts(10, 0), []);
  } finally {
    sockets.forEach(socket => socket.disconnect());
    gateway.onModuleDestroy();
    servers.forEach(server => server.close());
    await db.destroy();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
