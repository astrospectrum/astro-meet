import { signal } from '@angular/core';
import type { RnnoiseWorkletNode } from '@sapphi-red/web-noise-suppressor';

// The shared audio bus bypasses this chain completely.
export class VoiceEnhancer {
  readonly state = signal<'Loading' | 'On' | 'Off' | 'Unavailable'>('Loading');
  readonly speaking = signal(false);
  private readonly input: MediaStreamAudioSourceNode;
  private readonly meter: AnalyserNode;
  private readonly samples = new Float32Array(2048);
  private readonly timer: number;
  private processor?: RnnoiseWorkletNode;
  private closed = false;
  private lastVoice = 0;
  private hits = 0;
  private lastReport = 0;
  private floor = 0.002;

  constructor(
    private audio: AudioContext,
    stream: MediaStream,
    private volume: GainNode,
    private report: (speaking: boolean) => void,
  ) {
    this.input = audio.createMediaStreamSource(stream);
    this.input.connect(volume);
    this.meter = audio.createAnalyser();
    this.meter.fftSize = this.samples.length;
    volume.connect(this.meter);
    this.timer = window.setInterval(() => this.sample(), 70);
    void this.prepare();
  }

  private async prepare() {
    try {
      if (this.audio.sampleRate !== 48000 || !this.audio.audioWorklet) throw Error('Worklet unavailable');
      const { loadRnnoise, RnnoiseWorkletNode } = await import('@sapphi-red/web-noise-suppressor');
      if (this.closed) return;
      const [wasmBinary] = await Promise.all([
        loadRnnoise({ url: '/effects/audio/rnnoise.wasm', simdUrl: '/effects/audio/rnnoise_simd.wasm' }),
        this.audio.audioWorklet.addModule('/effects/audio/workletProcessor.js'),
      ]);
      if (this.closed) return;
      const processor = (this.processor = new RnnoiseWorkletNode(this.audio, { wasmBinary, maxChannels: 1 }));
      processor.channelCount = 1;
      processor.channelCountMode = 'explicit';
      processor.onprocessorerror = () => this.fallback();
      this.set(true);
    } catch {
      this.fallback();
    }
  }

  private fallback() {
    if (this.closed) return;
    this.input.disconnect();
    this.processor?.disconnect();
    this.input.connect(this.volume);
    this.state.set('Unavailable');
  }

  set(on: boolean) {
    if (!this.processor || this.closed || this.state() === 'Unavailable') return;
    this.input.disconnect();
    this.processor.disconnect();
    if (on) this.input.connect(this.processor).connect(this.volume);
    else this.input.connect(this.volume);
    this.state.set(on ? 'On' : 'Off');
  }

  private sample() {
    const now = performance.now();
    this.meter.getFloatTimeDomainData(this.samples);
    let energy = 0;
    for (const value of this.samples) energy += value * value;
    const rms = Math.sqrt(energy / this.samples.length);
    const audible =
      this.volume.gain.value > 0 &&
      this.audio.state === 'running' &&
      this.input.mediaStream.getAudioTracks()[0]?.enabled;
    if (audible && rms > Math.max(0.006, this.floor * 3)) {
      if (++this.hits >= 2) this.lastVoice = now;
    } else {
      this.hits = 0;
      this.floor += 0.05 * (Math.min(rms, 0.012) - this.floor);
    }
    const active = !!audible && this.lastVoice > 0 && now - this.lastVoice < 420;
    if (!audible) this.lastVoice = 0;
    if (active !== this.speaking() || (active && now - this.lastReport > 1200)) {
      this.speaking.set(active);
      this.report(active);
      this.lastReport = now;
    }
  }

  close() {
    this.closed = true;
    window.clearInterval(this.timer);
    this.input.disconnect();
    this.volume.disconnect(this.meter);
    this.processor?.disconnect();
    this.processor?.destroy();
  }
}
