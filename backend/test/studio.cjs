const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { SignalingGateway } = require('../dist/rooms/signaling.gateway');
const { RoomsService } = require('../dist/rooms/rooms.service');
const base = process.env.TEST_URL || 'http://127.0.0.1:4277';
process.env.SIGNALING_SECRET = require('node:crypto').randomBytes(32).toString('hex');
delete process.env.VERCEL;
const mode = process.argv[2] || 'sfu';
if (mode === 'sfu') {
  require('dotenv').config({path:require('node:path').join(__dirname,'../.env')});
  assert(process.env.CLOUDFLARE_SFU_APP_ID && process.env.CLOUDFLARE_SFU_API_TOKEN, 'SFU credentials required');
} else {
  delete process.env.CLOUDFLARE_SFU_APP_ID;
  delete process.env.CLOUDFLARE_SFU_API_TOKEN;
}
const type = mode === 'call' ? 'call' : 'broadcast';
process.env.NODE_ENV = mode === 'p2p' ? 'production' : 'development';
const rooms = new RoomsService({
  createRoom: async input => ({ ...input, code: 'test-room', is_live: true }),
  endRoomByCode: async () => {},
  findLiveByCode: async (code) => ({ code, host_id: 'host', host_name: 'Presenter', type, is_live: true }),
  renewBroadcast: async () => true,
  presence: async () => true,
  expireCall: async () => {},
});
const gateway = new SignalingGateway(rooms);
let server;
const mockApi = require('http').createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ live: true, changed: true }));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let browser,
  host,
  viewer,
  created = 0;
async function page(id, path, context) {
  const ctx = context ?? await browser.newContext({ permissions: ['camera', 'microphone'] });
  const p = await ctx.newPage();
  p.setDefaultTimeout(11000);
  p.on('pageerror', (e) => console.log('page error', e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(id, m.text().slice(0, 140));
  });
  await p.route('**/api/**', async (route) => {
    const user = { id, name: id };
    let json = { user };
    const url = route.request().url();
    if (url.endsWith('/end')) {
      json = await rooms.endRoom('test-room', user, route.request().postDataJSON()?.callHostKey);
    }
    if (/(broadcast|join|call)$/.test(url)) {
      if (route.request().url().endsWith('/broadcast')) created++;
      json = {
        ...(url.endsWith('/call')
          ? await rooms.createCall(user)
          : await rooms.joinRoom('test-room', user, route.request().postDataJSON()?.callHostKey)),
        iceServers: [],
        signalingUrl: 'http://127.0.0.1:' + server.address().port,
      };
    }
    await route.fulfill({
      json,
      headers: { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true' },
    });
  });
  if (id === 'host' && process.env.TEST_NO_MODELS) {
    await p.route('**/effects/{audio,face}/**', route => route.abort());
  } else if (id === 'host' && process.env.TEST_FACE && process.env.TEST_SPEECH) {
    await require('./enhancements.cjs').install(p);
  }
  await p.goto(base + path, { waitUntil: 'domcontentloaded' });
  return p;
}
const click = (p, t) => p.getByText(t, { exact: true }).first().click();
async function sample() {
  await sleep(750);
  return viewer.evaluate(async () => {
    const v = document.querySelector('video:not(.mirror)');
    const c = document.createElement('canvas');
    c.width = c.height = 100;
    const g = c.getContext('2d'),
      a = new AudioContext(),
      an = a.createAnalyser();
    a.createMediaStreamSource(v.srcObject).connect(an);
    const data = new Float32Array(an.fftSize);
    let peak = 0,
      frames = v.getVideoPlaybackQuality().totalVideoFrames;
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 100));
      an.getFloatTimeDomainData(data);
      peak = Math.max(peak, ...data);
    }
    g.drawImage(v, 0, 0, 100, 100);
    let red = 0,
      blue = 0,
      green = 0,
      d = g.getImageData(0, 0, 100, 100).data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 180 && d[i + 1] < 70 && d[i + 2] < 70) red++;
      if (d[i + 2] > 170 && d[i] < 130) blue++;
      if (d[i + 1] > 150 && d[i] < 110) green++;
    }
    await a.close();
    return { red, blue, green, peak, frames: v.getVideoPlaybackQuality().totalVideoFrames - frames };
  });
}
async function check(name, condition) {
  const m = await sample();
  console.log(name, m);
  assert(m.frames > 0 && condition(m), name);
}
async function run() {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      ...(process.env.TEST_SPEECH ? ['--use-file-for-fake-audio-capture=' + process.env.TEST_SPEECH] : []),
      '--auto-select-tab-capture-source-by-title=AstroTestSlide',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--enable-unsafe-swiftshader',
    ],
  });
  host = await page('host', '/app');
  if (type === 'call') {
    await click(host, 'Start a call');
    await host.getByText('End for everyone').waitFor();
    await host.reload();
    await host.getByText('End for everyone').waitFor();
    const secondTab = await page('host', '/room/test-room', host.context());
    await secondTab.getByText(/2 in call/).first().waitFor();
    assert.equal(await secondTab.getByText('End for everyone').count(), 0);
    await click(secondTab, 'Leave');
    await host.getByText(/1 in call/).first().waitFor();
    await secondTab.close();
  }
  if (type === 'broadcast') {
    await host.getByLabel('Broadcast title').fill('Test studio');
    await host.getByRole('button', { name: /Open studio/ }).click();
    await click(host, '4 Starting soon');
    assert.equal(created, 0);
    await click(host, 'Go live');
    await host.waitForURL('**/room/test-room');
    assert.equal(created, 1);
  }
  viewer = await page('viewer', '/room/test-room');
  await viewer.waitForFunction(() => document.querySelector('video:not(.mirror)')?.videoWidth > 0);
  await viewer
    .getByText(type === 'call' ? /2 in call/ : /1 watching/)
    .first()
    .waitFor();
  if (type === 'call') {
    assert.equal(await viewer.getByText('End for everyone').count(), 0);
    await viewer.getByText('Leave', { exact: true }).waitFor();
    if (process.env.TEST_ROLES) {
      host.on('dialog', dialog => dialog.accept());
      await click(host, 'End for everyone');
      await host.waitForURL('**/app');
      await viewer.getByText('The host ended this session.').waitFor();
      return;
    }
  }
  await click(viewer, 'Chat');
  await viewer.getByLabel('Message', { exact: true }).fill('12345 hello <b>test</b>');
  await click(viewer, 'Send');
  await host.getByText(/Chat 1/).click();
  await host.getByText('12345 hello <b>test</b>').waitFor();
  await click(viewer, '🔥');
  await host.locator('.reactions b').waitFor();
  await host.getByLabel('Message', { exact: true }).fill('3');
  await host.getByLabel('Message', { exact: true }).press('Enter');
  await viewer.locator('.messages p').getByText('3', { exact: true }).waitFor();
  await host.getByText('Studio', { exact: true }).click();
  console.log('chat, reaction, count pass');
  if (process.env.TEST_NO_MODELS) {
    await host.keyboard.press('1');
    await host.getByText(/AI filter unavailable/).waitFor();
    await host.getByText(/Face tracking unavailable/).waitFor();
    await check('fallback camera and microphone', m => m.green > 500 && m.peak > 0.001);
    return;
  }
  if (process.env.TEST_FACE && process.env.TEST_SPEECH) {
    return require('./enhancements.cjs').check(host, viewer);
  }
  {
    if (type === 'broadcast') await check('standby', (m) => m.blue > 6000 && m.peak < 0.001);
    await host.keyboard.press('1');
    await check('camera', (m) => m.peak > 0.001);
    const stream = await host.locator('video').first().evaluateHandle(video => video.srcObject);
    await click(host, 'Orbit');
    await check('Orbit theme', (m) => m.peak > 0.001);
    await click(host, 'Simple');
    assert(await host.locator('video').first().evaluate(
      (video, before) => video.srcObject === before && before.active, stream,
    ));
    await stream.dispose();
    await viewer.locator('.network summary').click();
    await viewer
      .locator('.studio-tools small')
      .filter({ hasText: /ms|kbps|loss/ })
      .waitFor();

    await host.keyboard.press('5');
    await check('break', (m) => m.blue < 500 && m.peak < 0.001);
    await click(host, '1 Camera');
  }
  const slide = await host.context().newPage();
  await slide.setContent(
    '<title>AstroTestSlide</title><body style="background:red"><h1>screen</h1><script>setInterval(()=>document.querySelector("h1").textContent=Date.now(),70)</script>',
  );
  await host.bringToFront();
  // Give Chrome a deterministic second audio source in place of OS loopback.
  await host.evaluate(() => {
    const devices = navigator.mediaDevices,
      capture = devices.getDisplayMedia.bind(devices);
    devices.getDisplayMedia = async (options) => {
      const s = await capture(options);
      s.getAudioTracks().forEach((t) => {
        s.removeTrack(t);
        t.stop();
      });
      const ctx = new AudioContext(),
        tone = ctx.createOscillator(),
        dest = ctx.createMediaStreamDestination();
      tone.connect(dest);
      tone.start();
      s.addTrack(dest.stream.getAudioTracks()[0]);
      return s;
    };
  });
  await host.keyboard.press('2');
  await host.getByText('Stop sharing', { exact: true }).waitFor();
  {
    await check('screen', (m) => m.red > 9800);
    const volume = async (name, key) => host.getByLabel(name + ' volume').press(key);
    await volume('Microphone', 'Home');
    await check('shared audio only', (m) => m.peak > 0.01);
    await volume('Shared audio', 'Home');
    await check('both down', (m) => m.peak < 0.001);
    await volume('Microphone', 'End');
    await host.getByLabel('Microphone volume').blur();
  }
  await host.keyboard.press('3');
  await check('combined', (m) => m.red < 9700 && m.red > 8000 && m.peak > 0.001);
  for (const shape of ['Circle', 'Rounded square', 'Rectangle']) {
    await click(host, shape);
    await sleep(280);
    const box = await host.locator('.move-cam').boundingBox();
    console.log(shape, box);
    assert(Math.abs(box.width / box.height - (shape === 'Rectangle' ? 16 / 9 : 1)) < 0.05);
  }
  await host.keyboard.press('1');
  await click(host, 'Blur');
  await host.waitForFunction(() =>
    performance.getEntriesByType('resource').some((r) => r.name.includes('selfie_segmentation') && r.name.includes('tflite')),
  );
  await host.waitForFunction(
    () => !document.querySelector('.studio-dock p[role=status]').innerText,
    {},
    { timeout: 20000 },
  );
  await check('blur', (m) => m.peak > 0.001);
  await click(host, 'Aurora');
  await check('background', (m) => m.blue > 1000);
  const photo = await slide.screenshot();
  await host
    .locator('input[type=file]')
    .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: photo });
  await check('photo', (m) => m.red > 8000);
  await click(host, 'Original');
  await click(host, 'Camera off');
  await check('camera off', (m) => m.red + m.blue + m.green < 500);
  await click(host, 'Camera on');
  await click(host, 'Mute');
  await check('muted', (m) => m.peak < 0.001);
  await click(host, 'Unmute');
  await check('unmuted', (m) => m.peak > 0.001);
  await host.setViewportSize({ width: 390, height: 844 });
  await sleep(350);
  if (process.env.T)
    await host.screenshot({ path: process.env.T + '/mobile-' + mode + '.png', fullPage: true });
  assert(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await click(host, 'Stop sharing');
  await host.setViewportSize({ width: 1440, height: 940 });
  await sleep(350);
  if (process.env.T)
    await host.screenshot({ path: process.env.T + '/desktop-' + mode + '.png', fullPage: true });
  await viewer.close();
  await host
    .getByText(type === 'call' ? /1 in call/ : /0 watching/)
    .first()
    .waitFor();
  host.on('dialog', (dialog) => dialog.accept());
  await click(host, type === 'call' ? 'End for everyone' : 'End broadcast');
  await host.waitForURL('**/app');
}
mockApi.listen(0, '127.0.0.1', () => {
  process.env.FRONTEND_URL = 'http://127.0.0.1:' + mockApi.address().port;
  if (mode === 'p2p') server = require('../../signal/server.js');
  else {
    server = require('http').createServer();
    gateway.attach(server, base);
  }
  server.listen(0, '127.0.0.1', () =>
    run()
      .then(() => console.log(mode, 'PASS'))
      .catch(async (e) => {
        console.error(e.message);
        for (const p of [host, viewer])
          if (p && !p.isClosed()) console.log((await p.locator('body').innerText()).slice(0, 850));
        process.exitCode = 1;
      })
      .finally(async () => {
        await browser?.close();
        gateway.onModuleDestroy();
        server.close();
        mockApi.close();
        process.exit(process.exitCode || 0);
      }),
  );
});
