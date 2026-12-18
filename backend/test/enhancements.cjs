const assert = require('node:assert/strict');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Optional deterministic camera and microphone sources for the existing studio test.
exports.install = async (page) => {
  await page.route('**/fixture.png', (route) => route.fulfill({ path: process.env.TEST_FACE }));
  await page.route('**/speech.wav', (route) => route.fulfill({ path: process.env.TEST_SPEECH }));
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const photo = new Image();
      photo.src = '/fixture.png';
      await photo.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      const audio = new AudioContext({ sampleRate: 48000 });
      const dest = audio.createMediaStreamDestination();
      const voice = audio.createBufferSource();
      voice.buffer = await audio.decodeAudioData(await (await fetch('/speech.wav')).arrayBuffer());
      const noise = audio.createBufferSource();
      noise.buffer = audio.createBuffer(1, 48000, 48000);
      const samples = noise.buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() - 0.5) * 0.09;
      const gain = audio.createGain();
      voice.loop = noise.loop = true;
      voice.connect(gain).connect(dest);
      noise.connect(dest);
      voice.start();
      noise.start();
      window.fixture = { x: 390, gain, dark: false };
      setInterval(() => {
        const { x, dark } = window.fixture;
        ctx.fillStyle = dark ? '#323232' : '#878787';
        ctx.fillRect(0, 0, 1280, 720);
        if (dark) return;
        // The marker under the face gives us a measurable position in decoded video.
        ctx.drawImage(photo, x - 450, 20, 1024, 1024);
        ctx.fillStyle = '#ff00ff';
        ctx.fillRect(x - 26, 428, 52, 27);
      }, 40);
      return new MediaStream([...canvas.captureStream(25).getTracks(), ...dest.stream.getAudioTracks()]);
    };
  });
};

async function measure(page, local = false) {
  await sleep(1200);
  return page.evaluate(async (local) => {
    const v = document.querySelector(local ? 'video' : 'video:not(.mirror)');
    const ctx = new AudioContext(),
      meter = ctx.createAnalyser();
    ctx.createMediaStreamSource(v.srcObject).connect(meter);
    const buf = new Float32Array(meter.fftSize);
    let energy = 0;
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 65));
      meter.getFloatTimeDomainData(buf);
      for (const value of buf) energy += value * value;
    }
    await ctx.close();
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;
    const g = canvas.getContext('2d');
    g.drawImage(v, 0, 0, 320, 180);
    const pixels = g.getImageData(0, 0, 320, 180).data;
    let total = 0,
      count = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 180 && pixels[i + 1] < 60 && pixels[i + 2] > 180) {
        total += (i / 4) % 320;
        count++;
      }
    return { x: total / count, luma: pixels[0], rms: Math.sqrt(energy / (15 * buf.length)) };
  }, local);
}
exports.check = async (host, viewer) => {
  const toggle = (name) => host.getByRole('switch', { name }).click();
  await host.keyboard.press('1');
  await host.locator('.camera-status').filter({ hasText: 'Face in frame' }).waitFor({ timeout: 18000 });
  await host.locator('[role=switch][aria-checked=true]').filter({ hasText: 'Noise cancellation' }).waitFor();
  const speaking = viewer.locator('article.talking:has(video:not(.mirror))');
  await speaking.waitFor();
  const left = await measure(viewer);
  await host.evaluate(() => (window.fixture.x = 880));
  const right = await measure(viewer);
  await toggle('Auto framing');
  const original = await measure(viewer);
  console.log({ left, right, original });
  assert(Math.abs(left.x - 160) < 20 && Math.abs(right.x - 160) < 20 && original.x > 205);
  assert(right.rms > 0.004);
  await host.evaluate(() => (window.fixture.dark = true));
  await host.getByText('Orbit', { exact: true }).first().click();
  const brightened = await measure(viewer);
  await toggle('Auto lighting');
  const dim = await measure(viewer);
  console.log({ brightened, dim });
  assert(brightened.luma > dim.luma + 12);
  await host.evaluate(() => (window.fixture.gain.gain.value = 0));
  const filtered = await measure(host, true);
  await speaking.waitFor({ state: 'hidden' });
  await toggle('Noise cancellation');
  const unfiltered = await measure(host, true);
  console.log({ filtered, unfiltered });
  assert(unfiltered.rms > 0.01 && filtered.rms < unfiltered.rms * 0.5);
  await toggle('Noise cancellation');
  await host.evaluate(() => (window.fixture.gain.gain.value = 1));
  await speaking.waitFor();
  await host.getByText('Mute', { exact: true }).click();
  await speaking.waitFor({ state: 'hidden', timeout: 2000 });
  await host.getByText('Unmute', { exact: true }).click();
  await speaking.waitFor();
  await host.keyboard.press('5');
  await speaking.waitFor({ state: 'hidden', timeout: 2000 });
  console.log('Speaker transitions passed');
};
