import { signal } from '@angular/core';
import type { SelfieSegmentation } from '@mediapipe/selfie_segmentation';

type Segmenter = typeof SelfieSegmentation;
let library: Promise<Segmenter> | undefined;
function load() {
  return (library ??= new Promise<Segmenter>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/effects/selfie_segmentation.js';
    script.onload = () => resolve((window as any).SelfieSegmentation);
    script.onerror = reject;
    document.head.append(script);
  }));
}

export class Background {
  readonly mode = signal('Original');
  readonly status = signal('');
  private readonly output = document.createElement('canvas');
  private readonly mask = document.createElement('canvas');
  private model?: SelfieSegmentation;
  private photo?: ImageBitmap;
  private busy = false;
  private last = -100;
  private stopped = false;
  private failed = false;

  async upload(file?: File) {
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      if (this.stopped) return bitmap.close();
      this.photo?.close();
      this.photo = bitmap;
      this.select('Photo');
    } catch {
      this.status.set('Choose a readable image.');
    }
  }

  select(mode: string) {
    this.failed = false;
    this.status.set('');
    this.mode.set(mode);
  }

  private async segment(camera: HTMLVideoElement) {
    this.busy = true;
    try {
      if (!this.model) {
        this.status.set('Loading background effects…');
        const Model = await load();
        if (this.stopped) return;
        this.model = new Model({ locateFile: (path) => '/effects/' + path });
        this.model.setOptions({ modelSelection: 1 });
        this.model.onResults(({ segmentationMask }) => {
          if (this.stopped) return;
          this.mask.width = 512;
          this.mask.height = 288;
          this.mask.getContext('2d')!.drawImage(segmentationMask, 0, 0, 512, 288);
          this.status.set('');
        });
      }
      await this.model.send({ image: camera });
    } catch {
      this.failed = true;
      if (this.mode() !== 'Original')
        this.status.set('Background unavailable. Select Original to show your camera.');
    } finally {
      this.busy = false;
      if (this.stopped) void this.model?.close();
    }
  }

  frame(cam: HTMLVideoElement) {
    if (this.mode() === 'Original') return cam;
    if (!this.busy && !this.failed && performance.now() - this.last > 80) {
      this.last = performance.now();
      void this.segment(cam);
    }
    const c = this.output,
      ctx = c.getContext('2d')!;
    const w = cam.videoWidth,
      h = cam.videoHeight;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (this.mask.width === 512 && !this.failed) {
      ctx.drawImage(this.mask, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-in';
      ctx.drawImage(cam, 0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'destination-over';
    if (this.mode() === 'Blur') {
      ctx.filter = 'blur(18px)';
      ctx.drawImage(cam, -40, -40, w + 80, h + 80);
    } else if (this.mode() === 'Photo' && this.photo) {
      const scale = Math.max(w / this.photo.width, h / this.photo.height);
      const pw = this.photo.width * scale,
        ph = this.photo.height * scale;
      ctx.drawImage(this.photo, (w - pw) / 2, (h - ph) / 2, pw, ph);
    } else {
      const gradient = ctx.createLinearGradient(0, 0, w, h);
      gradient.addColorStop(0, '#13204a');
      gradient.addColorStop(0.55, '#213fff');
      gradient.addColorStop(1, '#b0a3ff');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
    return c;
  }

  close() {
    this.stopped = true;
    this.photo?.close();
    if (!this.busy) void this.model?.close();
  }
}
