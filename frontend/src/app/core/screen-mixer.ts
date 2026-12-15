import { computed, signal } from '@angular/core';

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
  private readonly desktop: HTMLVideoElement;
  private readonly camera: HTMLVideoElement;
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d', {alpha: false})!;
  private timer?: number;
  private output?: MediaStream;
  private closed = false;
  readonly ratio = signal(cameraRatio);
  private readonly bounds = computed(() => ({
    w: Math.min(1, cameraRatio / this.ratio()),
    h: Math.min(1, this.ratio() / cameraRatio),
  }));
  private readonly layout = signal({x: .97, y: .95, size: .24});
  readonly box = computed(() => {
    const {x,y,size} = this.layout();
    const w = size * this.bounds().w, h = size * this.bounds().h;
    return {left:x*(1-w), top:y*(1-h), w, h};
  });

  constructor(private display: MediaStreamTrack, private webcam: MediaStreamTrack) {
    this.desktop = source(display);
    this.camera = source(webcam);
  }

  async start() {
    await Promise.all([this.desktop.play(), this.camera.play()]);
    if (this.closed || this.display.readyState === 'ended') throw Error('Share ended');
    this.draw();
    this.output = this.canvas.captureStream(30);
    this.timer = window.setInterval(() => this.draw(), 1000 / 30);
    return this.output;
  }

  private draw() {
    const {videoWidth: sw, videoHeight: sh} = this.desktop;
    if (!sw || !sh || this.desktop.readyState < 2) return;
    const scale = Math.min(1, 1920 / Math.max(sw,sh));
    const width = Math.max(2, Math.round(sw*scale/2)*2);
    const height = Math.max(2, Math.round(sh*scale/2)*2);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.ratio.set(width/height);
    }
    const ctx = this.ctx;
    ctx.drawImage(this.desktop,0,0,width,height);
    const cam = this.camera;
    if (!this.webcam.enabled || this.webcam.readyState !== 'live' || cam.readyState < 2) return;
    const box = this.box();
    const x = box.left*width, y = box.top*height, w = box.w*width, h = box.h*height;
    const zoom = Math.max(w/cam.videoWidth,h/cam.videoHeight);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,h*.09);
    ctx.clip();
    ctx.drawImage(cam,(cam.videoWidth-w/zoom)/2,(cam.videoHeight-h/zoom)/2,w/zoom,h/zoom,x,y,w,h);
    ctx.strokeStyle = '#ffffffbb';
    ctx.lineWidth = Math.max(3,width/360);
    ctx.stroke();
    ctx.restore();
  }

  private drag?: {
    id: number; x: number; y: number; rect: DOMRect;
    box: ReturnType<ScreenMixer['box']>; resize: boolean; size: number;
  };

  begin(event: PointerEvent, resize: boolean) {
    if (event.button !== 0 || !event.isPrimary) return;
    const button = event.currentTarget as HTMLElement;
    button.setPointerCapture(event.pointerId);
    this.drag = {id:event.pointerId, x:event.clientX, y:event.clientY,
      rect:button.parentElement!.parentElement!.getBoundingClientRect(),
      box:this.box(), resize, size:this.layout().size};
  }

  move(event: PointerEvent) {
    const d = this.drag;
    if (!d || d.id !== event.pointerId) return;
    const dx = (event.clientX-d.x)/d.rect.width, dy = (event.clientY-d.y)/d.rect.height;
    const b = d.box;
    if (!d.resize) return this.place(b.left+dx,b.top+dy,d.size);
    const delta = Math.abs(dx/b.w) > Math.abs(dy/b.h) ? dx/b.w : dy/b.h;
    const size = Math.max(.12, Math.min(.55,d.size*(1-delta)));
    this.place(b.left+b.w-size*this.bounds().w,b.top+b.h-size*this.bounds().h,size);
  }

  end() { this.drag = undefined; }

  key(event: KeyboardEvent, resize: boolean) {
    if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = (event.shiftKey ? .05 : .01) * (['ArrowUp','ArrowLeft'].includes(event.key) ? -1 : 1);
    const b = this.box();
    const horizontal = ['ArrowLeft','ArrowRight'].includes(event.key);
    if (resize) this.place(b.left,b.top,Math.max(.12,Math.min(.55,this.layout().size-step)));
    else this.place(b.left+(horizontal?step:0),b.top+(horizontal?0:step),this.layout().size);
  }

  private place(left:number,top:number,size:number) {
    this.layout.set({size,x:clamp(left/(1-size*this.bounds().w),1),
      y:clamp(top/(1-size*this.bounds().h),1)});
  }

  stop() {
    this.closed = true;
    window.clearInterval(this.timer);
    this.output?.getTracks().forEach(t => t.stop());
    this.display.stop();
    this.desktop.srcObject = this.camera.srcObject = null;
  }
}
