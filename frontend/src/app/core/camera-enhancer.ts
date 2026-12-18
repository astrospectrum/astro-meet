import { signal } from '@angular/core';
import type { FaceDetection, NormalizedRect } from '@mediapipe/face_detection';

let library: Promise<typeof FaceDetection> | undefined;
function loadDetector() {
  return (library ??= new Promise<typeof FaceDetection>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/effects/face/face_detection.js';
    script.onload = () =>
      resolve((window as unknown as { FaceDetection: typeof FaceDetection }).FaceDetection);
    script.onerror = reject;
    document.head.append(script);
  }));
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class CameraEnhancer {
  readonly framing = signal(true);
  readonly lighting = signal(true);
  readonly status = signal('Looking for a face');
  readonly correction = signal(0);
  private detector?: FaceDetection;
  private face?: NormalizedRect;
  private lastSeen = 0;
  private lastSample = -300;
  private busy = false;
  private closed = false;
  private failed = false;
  private readonly sample = document.createElement('canvas');
  private readonly pixels = this.sample.getContext('2d', { willReadFrequently: true })!;
  private gain = 1;
  private targetGain = 1;
  private centerX = 0.5;
  private centerY = 0.5;
  private zoom = 1;

  constructor() {
    this.sample.width = 48;
    this.sample.height = 30;
  }

  private async detect(cam: HTMLVideoElement) {
    this.busy = true;
    try {
      if (!this.detector) {
        const Model = await loadDetector();
        if (this.closed) return;
        this.detector = new Model({ locateFile: (path) => '/effects/face/' + path });
        this.detector.setOptions({ model: 'short', minDetectionConfidence: 0.55 });
        this.detector.onResults(({ detections }) => {
          if (this.closed || !this.framing()) return;
          // Keep a wide shot when multiple people are in front of one camera.
          if (detections.length === 1) {
            this.face = detections[0].boundingBox;
            this.lastSeen = performance.now();
            this.status.set('Face in frame');
          } else if (detections.length > 1 || performance.now() - this.lastSeen > 850) {
            this.face = undefined;
            this.status.set(detections.length ? 'Group view' : 'Looking for a face');
          }
        });
      }
      await this.detector.send({ image: cam });
    } catch {
      this.failed = true;
      this.face = undefined;
      this.status.set('Face tracking unavailable');
    } finally {
      this.busy = false;
      if (this.closed) void this.detector?.close();
    }
  }

  private exposure(cam: HTMLVideoElement, face?: NormalizedRect) {
    const w = cam.videoWidth,
      h = cam.videoHeight;
    const fw = face?.width ?? 0.64,
      fh = face?.height ?? 0.72;
    const x = clamp((face?.xCenter ?? 0.5) - fw / 2, 0, 1 - fw);
    const y = clamp((face?.yCenter ?? 0.5) - fh / 2, 0, 1 - fh);
    this.pixels.drawImage(cam, x * w, y * h, fw * w, fh * h, 0, 0, 48, 30);
    const pixels = this.pixels.getImageData(0, 0, 48, 30).data;
    let total = 0;
    for (let i = 0; i < pixels.length; i += 4)
      total += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    const luma = total / (48 * 30);
    this.targetGain = clamp(luma < 95 ? 95 / Math.max(1, luma) : luma > 180 ? 180 / luma : 1, 0.78, 1.65);
  }

  crop(cam: HTMLVideoElement, aspect: number) {
    const now = performance.now();
    if (!this.framing()) this.face = undefined;
    if (now - this.lastSample >= 200) {
      this.lastSample = now;
      if (this.framing() && !this.busy && !this.failed) void this.detect(cam);
      if (this.lighting()) this.exposure(cam, this.face);
      this.correction.set(this.lighting() ? Math.round((this.gain - 1) * 100) : 0);
    }
    const f = this.face;
    const sw = cam.videoWidth,
      sh = cam.videoHeight;
    const fullWidth = Math.min(sw, sh * aspect),
      fullHeight = fullWidth / aspect;
    // Leave room to pan to an off-centre face without cutting off the chin.
    let zoom = 1;
    if (f) {
      const edge = Math.max(0.1, Math.min(f.xCenter, 1 - f.xCenter));
      const panZoom = fullWidth / (2 * edge * sw);
      const faceHeight = Math.max(0.01, f.height) * sh;
      zoom = clamp(
        Math.min((0.5 * fullHeight) / faceHeight, Math.max(panZoom, (0.39 * fullHeight) / faceHeight)),
        1,
        1.75,
      );
    }
    this.zoom += (zoom - this.zoom) * 0.085;
    this.centerX += ((f?.xCenter ?? 0.5) - this.centerX) * 0.11;
    this.centerY += ((f ? f.yCenter + 0.22 * f.height : 0.5) - this.centerY) * 0.11;
    this.gain += ((this.lighting() ? this.targetGain : 1) - this.gain) * 0.1;
    const width = fullWidth / this.zoom,
      height = fullHeight / this.zoom;
    return {
      x: clamp(sw * this.centerX - width / 2, 0, sw - width),
      y: clamp(sh * this.centerY - height / 2, 0, sh - height),
      width,
      height,
      gain: Math.abs(this.gain - 1) < 0.01 ? 1 : this.gain,
    };
  }

  close() {
    this.closed = true;
    if (!this.busy) void this.detector?.close();
  }
}
