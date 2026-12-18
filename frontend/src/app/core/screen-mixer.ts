import { VoiceEnhancer } from './voice-enhancer';
import { CameraEnhancer } from './camera-enhancer';
import { computed, signal } from '@angular/core';

import { Background } from './background';

export const scenes = ['Camera', 'Screen', 'Combined', 'Starting soon', 'Be right back'] as const;
export type Scene = (typeof scenes)[number];

const cameraRatio = 16 / 9;
const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

function source(track: MediaStreamTrack) {
  const video = document.createElement('video');
  video.muted = video.playsInline = true;
  video.srcObject = new MediaStream([track]);
  return video;
}

// Compose once on the publisher so every receiver gets the same layout.
export class ScreenMixer {
  readonly scene = signal<Scene>('Camera');
  readonly shape = signal('Rectangle');
  readonly background = new Background();
  readonly sharing = signal(false);
  readonly hasSound = signal(false);
  readonly mic = signal(100);
  readonly sound = signal(100);
  readonly overlay = computed(() => this.scene() === 'Combined');
  readonly cameraAI = new CameraEnhancer();
  readonly voiceAI: VoiceEnhancer;
  private readonly audio = new AudioContext({ sampleRate: 48000 });
  private readonly destination = this.audio.createMediaStreamDestination();
  private readonly voice = this.audio.createGain();
  private readonly system = this.audio.createGain();
  private soundSource?: MediaStreamAudioSourceNode;
  private desktop?: HTMLVideoElement;
  private display?: MediaStream;
  private readonly webcam: MediaStreamTrack;
  private readonly aspect = computed(() => (this.shape() === 'Rectangle' ? cameraRatio : 1));
  private readonly camera: HTMLVideoElement;
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d', { alpha: false })!;
  private timer?: number;
  private output?: MediaStream;
  private closed = false;
  readonly ratio = signal(cameraRatio);
  private readonly bounds = computed(() => ({
    w: Math.min(1, this.aspect() / this.ratio()),
    h: Math.min(1, this.ratio() / this.aspect()),
  }));
  private readonly layout = signal({ x: 0.97, y: 0.95, size: 0.24 });
  readonly box = computed(() => {
    const { x, y, size } = this.layout();
    const w = size * this.bounds().w,
      h = size * this.bounds().h;
    return { left: x * (1 - w), top: y * (1 - h), w, h };
  });

  constructor(
    private raw: MediaStream,
    report: (speaking: boolean) => void,
  ) {
    this.webcam = raw.getVideoTracks()[0];
    this.camera = source(this.webcam);
    this.voice.connect(this.destination);
    this.voiceAI = new VoiceEnhancer(this.audio, raw, this.voice, report);
    this.system.connect(this.destination);
  }

  async start() {
    await this.camera.play();
    if (this.closed) throw Error('Studio closed');
    this.draw();
    this.output = this.canvas.captureStream(30);
    this.output.addTrack(this.destination.stream.getAudioTracks()[0]);
    this.timer = window.setInterval(() => this.draw(), 1000 / 30);
    return this.output;
  }

  get suspended() {
    return this.audio.state !== 'running';
  }
  resume() {
    return this.audio.resume();
  }
  private levels() {
    const scene = this.scene();
    const paused = scene === 'Starting soon' || scene === 'Be right back';
    this.voice.gain.value = paused ? 0 : this.mic() / 100;
    this.system.gain.value = scene === 'Screen' || scene === 'Combined' ? this.sound() / 100 : 0;
  }

  choose(scene: Scene) {
    this.scene.set(scene);
    this.levels();
    this.draw();
  }

  volume(mic: boolean, value: number) {
    (mic ? this.mic : this.sound).set(value);
    this.levels();
  }

  async share(stream: MediaStream, scene: Scene) {
    if (this.closed) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const track = stream.getVideoTracks()[0];
    this.display = stream;
    this.desktop = source(track);
    track.onended = () => this.release();
    const audio = stream.getAudioTracks()[0];
    if (audio) {
      this.soundSource = this.audio.createMediaStreamSource(stream);
      this.soundSource.connect(this.system);
      this.hasSound.set(true);
      audio.onended = () => this.hasSound.set(false);
    }
    await this.desktop.play();
    if (this.display !== stream) return;
    this.sharing.set(true);
    this.choose(scene);
  }

  release() {
    this.display?.getTracks().forEach((t) => t.stop());
    this.display = undefined;
    this.soundSource?.disconnect();
    this.soundSource = undefined;
    this.hasSound.set(false);
    this.sharing.set(false);
    if (this.desktop) this.desktop.srcObject = null;
    this.desktop = undefined;
    if (!this.closed && ['Combined', 'Screen'].includes(this.scene())) this.choose('Camera');
  }

  private draw() {
    const scene = this.scene(),
      cam = this.camera;
    const desktop = scene === 'Combined' || scene === 'Screen' ? this.desktop : undefined;
    const sw = desktop?.videoWidth || 1280,
      sh = desktop?.videoHeight || 720;
    const scale = Math.min(1, 1920 / Math.max(sw, sh));
    const width = Math.max(2, Math.round((sw * scale) / 2) * 2);
    const height = Math.max(2, Math.round((sh * scale) / 2) * 2);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.ratio.set(width / height);
    }
    const ctx = this.ctx;
    ctx.fillStyle = '#13141a';
    ctx.fillRect(0, 0, width, height);
    if (scene === 'Starting soon' || scene === 'Be right back') {
      ctx.save();
      ctx.fillStyle = scene === 'Starting soon' ? '#213fff' : '#13141a';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#ffffff44';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(1060, 165, 330, 135, (i * Math.PI) / 3, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.fillStyle = '#caff59';
      ctx.font = '26px monospace';
      ctx.fillText('ASTRO MEET   /   ' + (scene === 'Starting soon' ? 'STANDBY' : 'INTERMISSION'), 74, 116);
      ctx.fillStyle = '#f7f6ef';
      ctx.font = 'italic 165px Georgia';
      ctx.fillText(scene + '.', 66, 480, 1140);
      ctx.restore();
      return;
    }
    if (desktop && desktop.readyState >= 2) ctx.drawImage(desktop, 0, 0, width, height);
    if (scene === 'Screen' || !this.webcam.enabled || this.webcam.readyState !== 'live' || cam.readyState < 2)
      return;
    const box = this.box();
    const [x, y, w, h] = desktop
      ? [box.left * width, box.top * height, box.w * width, box.h * height]
      : [0, 0, width, height];
    const crop = this.cameraAI.crop(cam, w / h);
    ctx.save();
    if (desktop) {
      ctx.beginPath();
      ctx.roundRect(
        x,
        y,
        w,
        h,
        h * (this.shape() === 'Circle' ? 0.5 : this.shape() === 'Square' ? 0.2 : 0.09),
      );
      ctx.clip();
    }
    if (crop.gain !== 1) ctx.filter = 'brightness(' + crop.gain + ')';
    ctx.drawImage(this.background.frame(cam), crop.x, crop.y, crop.width, crop.height, x, y, w, h);
    if (desktop) {
      ctx.strokeStyle = '#ffffffbb';
      ctx.lineWidth = Math.max(3, width / 360);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drag?: {
    id: number;
    x: number;
    y: number;
    rect: DOMRect;
    box: ReturnType<ScreenMixer['box']>;
    resize: boolean;
    size: number;
  };

  begin(event: PointerEvent, resize: boolean) {
    if (event.button !== 0 || !event.isPrimary) return;
    const button = event.currentTarget as HTMLElement;
    button.setPointerCapture(event.pointerId);
    this.drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rect: button.parentElement!.parentElement!.getBoundingClientRect(),
      box: this.box(),
      resize,
      size: this.layout().size,
    };
  }

  move(event: PointerEvent) {
    const d = this.drag;
    if (!d || d.id !== event.pointerId) return;
    const dx = (event.clientX - d.x) / d.rect.width,
      dy = (event.clientY - d.y) / d.rect.height;
    const b = d.box;
    if (!d.resize) return this.place(b.left + dx, b.top + dy, d.size);
    const delta = Math.abs(dx / b.w) > Math.abs(dy / b.h) ? dx / b.w : dy / b.h;
    const size = Math.max(0.12, Math.min(0.55, d.size * (1 - delta)));
    this.place(b.left + b.w - size * this.bounds().w, b.top + b.h - size * this.bounds().h, size);
  }

  end() {
    this.drag = undefined;
  }

  key(event: KeyboardEvent, resize: boolean) {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = (event.shiftKey ? 0.05 : 0.01) * (['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1);
    const b = this.box();
    const horizontal = ['ArrowLeft', 'ArrowRight'].includes(event.key);
    if (resize) this.place(b.left, b.top, Math.max(0.12, Math.min(0.55, this.layout().size - step)));
    else this.place(b.left + (horizontal ? step : 0), b.top + (horizontal ? 0 : step), this.layout().size);
  }

  private place(left: number, top: number, size: number) {
    this.layout.set({
      size,
      x: clamp(left / (1 - size * this.bounds().w), 1),
      y: clamp(top / (1 - size * this.bounds().h), 1),
    });
  }

  stop() {
    this.closed = true;
    window.clearInterval(this.timer);
    this.output?.getTracks().forEach((t) => t.stop());
    this.release();
    this.raw.getTracks().forEach((t) => t.stop());
    this.destination.stream.getTracks().forEach((t) => t.stop());
    this.camera.srcObject = null;
    this.cameraAI.close();
    this.voiceAI.close();
    this.background.close();
    void this.audio.close();
  }
}
