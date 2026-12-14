import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, inject, viewChild } from '@angular/core';

@Component({
  selector: 'astro-orbit',
  template: '<canvas #art width="1100" height="1100" aria-hidden="true"></canvas>',
})
export class OrbitComponent implements AfterViewInit, OnDestroy {
  private art = viewChild.required<ElementRef<HTMLCanvasElement>>('art');
  private zone = inject(NgZone);
  private frame = 0;
  private observer?: IntersectionObserver;

  ngAfterViewInit() {
    const canvas = this.art().nativeElement;
    const ctx = canvas.getContext('2d')!;
    // Cache a lit cross-section. Depth-sorted slices give the knot its ribbed surface.
    const slice = document.createElement('canvas');
    slice.width = slice.height = 310;
    const brush = slice.getContext('2d')!;
    const light = brush.createRadialGradient(91,57,0,155,155,156);
    ['#dbe5ff','#8cafff','#497afa','#224bff','#102ced','#081aae','#040969','#030640'].forEach((v,i)=>light.addColorStop(i/7,v));
    brush.fillStyle = light;
    brush.beginPath();
    brush.arc(155,155,154,0,Math.PI*2);
    brush.fill();
    brush.strokeStyle = '#a7cdff';
    brush.lineWidth = 1.6;
    brush.stroke();
    const render = (angle:number) => {
      const points = Array.from({length:390}, (_,i)=>{
        const t = i*Math.PI/195;
        const x = (Math.sin(t)+2*Math.sin(2*t))*139;
        const y = (Math.cos(t)-2*Math.cos(2*t))*139;
        const z = -Math.sin(3*t)*205;
        return { x, y:y*Math.cos(angle)-z*Math.sin(angle), z:y*Math.sin(angle)+z*Math.cos(angle) };
      });
      ctx.clearRect(0,0,1100,1100);
      ctx.save();
      ctx.translate(550,514);
      ctx.scale(.91,.91);
      ctx.rotate(-0.36);
      for(const p of points.sort((a,b)=>a.z-b.z)) {
        const radius = 139+p.z*.044;
        ctx.drawImage(slice,p.x-radius,p.y-radius,2*radius,2*radius);
      }
      ctx.restore();
    };
    render(.35);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.zone.runOutsideAngular(()=>{
      let last = 0;
      const tick = (time:number)=>{
        if(time-last>65) {
          render(.35+.26*Math.sin(time/3300));
          last = time;
        }
        this.frame = requestAnimationFrame(tick);
      };
      this.observer = new IntersectionObserver(([entry])=>{
        cancelAnimationFrame(this.frame);
        if(entry.isIntersecting) this.frame=requestAnimationFrame(tick);
      });
      this.observer.observe(canvas);
    });
  }
  ngOnDestroy() {
    this.observer?.disconnect();
    cancelAnimationFrame(this.frame);
  }
}
