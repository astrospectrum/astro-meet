import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  inject,
  signal,
} from '@angular/core';

@Component({
  selector: 'app-mascot-stage',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      .stage-perspective {
        perspective: 1150px;
      }
      .preserve-3d {
        transform-style: preserve-3d;
      }
      .layer-reticle {
        transform: translateZ(-80px);
      }
      .layer-back {
        transform: translateZ(-32px);
      }
      .layer-base {
        transform: translateZ(12px);
      }
      .layer-visor {
        transform: translateZ(50px);
      }
      .layer-eyes {
        transform: translateZ(84px);
      }
      .layer-front {
        transform: translateZ(114px);
      }
      .eye-blink {
        animation: astroBlink 5s ease-in-out infinite;
        transform-origin: center;
      }
      .reticle-spin {
        animation: reticleRotate 38s linear infinite;
        transform-origin: 140px 140px;
      }
      .reticle-spin-rev {
        animation: reticleRotateReverse 26s linear infinite;
        transform-origin: 140px 140px;
      }
      @keyframes astroBlink {
        0%,
        92%,
        100% {
          transform: scaleY(1);
        }
        96% {
          transform: scaleY(0.1);
        }
      }
      @keyframes reticleRotate {
        from {
          transform: rotate(0deg);
        }
        to {
          transform: rotate(360deg);
        }
      }
      @keyframes reticleRotateReverse {
        from {
          transform: rotate(360deg);
        }
        to {
          transform: rotate(0deg);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .eye-blink,
        .reticle-spin,
        .reticle-spin-rev {
          animation: none;
        }
      }
    `,
  ],
  template: `
    <div
      class="stage-perspective relative w-full h-[420px] sm:h-[520px] lg:h-[600px] flex items-center justify-center select-none overflow-hidden rounded-2xl border border-[#E2DFD7] bg-[#FBFBF8] shadow-[0_24px_60px_-28px_rgba(10,12,16,0.14)]"
      (pointermove)="onPointerMove($event)"
      (pointerleave)="resetPointer()"
    >
      <div
        class="pointer-events-none absolute inset-0 opacity-45"
        style="background-image: radial-gradient(#CAC5B9 1px, transparent 1px); background-size: 24px 24px;"
      ></div>

      <span class="absolute top-4 left-4 text-xs font-mono text-slate-400 pointer-events-none">+</span>
      <span class="absolute top-4 right-4 text-xs font-mono text-slate-400 pointer-events-none">+</span>
      <span class="absolute bottom-10 left-4 text-xs font-mono text-slate-400 pointer-events-none">+</span>
      <span class="absolute bottom-10 right-4 text-xs font-mono text-slate-400 pointer-events-none">+</span>

      <div class="mascot-rings absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          class="signal-ring-1 absolute w-56 h-56 rounded-full border border-[#0A0C10]/30 opacity-0 scale-50"
        ></div>
        <div
          class="signal-ring-2 absolute w-80 h-80 rounded-full border border-[#0A0C10]/18 opacity-0 scale-50"
        ></div>
        <div
          class="signal-ring-3 absolute w-[440px] h-[440px] rounded-full border border-dashed border-[#0A0C10]/18 opacity-0 scale-50"
        ></div>
      </div>

      <div class="mascot-call-pair absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          class="call-tile-left w-36 sm:w-44 h-28 sm:h-32 bg-white border border-[#D8D4CA] rounded-xl shadow-[0_20px_44px_-14px_rgba(10,12,16,0.18)] p-3.5 flex flex-col justify-between opacity-0"
        >
          <div class="flex items-center justify-between">
            <span class="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-500">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Host
            </span>
            <span class="text-[10px] font-mono text-slate-400">HD</span>
          </div>
          <div class="flex items-center gap-2.5">
            <span class="w-7 h-7 rounded-full bg-[#0A0C10] text-white text-[10px] font-semibold flex items-center justify-center">
              A
            </span>
            <div class="flex-1 flex items-center gap-1">
              <span class="h-2.5 w-1 rounded-full bg-slate-300"></span>
              <span class="h-4 w-1 rounded-full bg-[#0A0C10]"></span>
              <span class="h-3 w-1 rounded-full bg-slate-400"></span>
              <span class="h-5 w-1 rounded-full bg-[#0A0C10]"></span>
              <span class="h-2 w-1 rounded-full bg-slate-300"></span>
            </div>
          </div>
        </div>

        <div
          class="call-tile-right w-36 sm:w-44 h-28 sm:h-32 bg-[#0A0C10] text-white border border-slate-800 rounded-xl shadow-[0_20px_44px_-14px_rgba(10,12,16,0.4)] p-3.5 flex flex-col justify-between opacity-0"
        >
          <div class="flex items-center justify-between">
            <span class="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              Guest
            </span>
            <span class="text-[10px] font-mono text-slate-500">E2E</span>
          </div>
          <div class="flex items-center gap-2.5">
            <span class="w-7 h-7 rounded-full bg-white text-[#0A0C10] text-[10px] font-semibold flex items-center justify-center">
              B
            </span>
            <div class="flex-1 flex items-center gap-1">
              <span class="h-2 w-1 rounded-full bg-slate-700"></span>
              <span class="h-4 w-1 rounded-full bg-emerald-400"></span>
              <span class="h-3 w-1 rounded-full bg-slate-500"></span>
              <span class="h-2.5 w-1 rounded-full bg-slate-600"></span>
              <span class="h-3.5 w-1 rounded-full bg-white"></span>
            </div>
          </div>
        </div>

        <div
          class="call-code-pill absolute bottom-12 sm:bottom-16 px-4 py-1.5 rounded-full bg-white border border-[#D8D4CA] shadow-md text-[11px] font-mono tracking-[0.22em] text-[#0A0C10] opacity-0 scale-90"
        >
          PRIVATE · P2P
        </div>
      </div>

      <div
        class="mascot-pointer preserve-3d transition-transform duration-150 ease-out"
        [style.transform]="pointerTransform()"
      >
        <div class="mascot-rig preserve-3d relative w-60 h-68 sm:w-72 sm:h-80">
          <div class="layer-reticle preserve-3d absolute inset-0 flex items-center justify-center">
            <svg viewBox="0 0 280 280" class="w-full h-full" aria-hidden="true">
              <g class="reticle-spin">
                <circle
                  cx="140"
                  cy="140"
                  r="128"
                  fill="none"
                  stroke="#CEC9BE"
                  stroke-width="1"
                  stroke-dasharray="3 8"
                />
                <line x1="140" y1="6" x2="140" y2="18" stroke="#64748B" stroke-width="1.5" />
                <line x1="140" y1="262" x2="140" y2="274" stroke="#64748B" stroke-width="1.5" />
                <line x1="6" y1="140" x2="18" y2="140" stroke="#64748B" stroke-width="1.5" />
                <line x1="262" y1="140" x2="274" y2="140" stroke="#64748B" stroke-width="1.5" />
              </g>
              <g class="reticle-spin-rev">
                <circle
                  cx="140"
                  cy="140"
                  r="108"
                  fill="none"
                  stroke="#E2DFD7"
                  stroke-width="1"
                />
              </g>
            </svg>
          </div>

          <div class="layer-back preserve-3d absolute inset-0">
            <svg viewBox="0 0 260 280" class="w-full h-full" aria-hidden="true">
              <ellipse cx="130" cy="252" rx="74" ry="12" fill="#0A0C10" opacity="0.14" />
              <rect x="38" y="96" width="16" height="64" rx="8" fill="#1E2430" />
              <rect x="206" y="96" width="16" height="64" rx="8" fill="#1E2430" />
            </svg>
          </div>

          <div class="layer-base preserve-3d absolute inset-0">
            <svg viewBox="0 0 260 280" class="w-full h-full drop-shadow-2xl" aria-hidden="true">
              <defs>
                <linearGradient id="astroChassis" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#1E2430" />
                  <stop offset="100%" stop-color="#07090D" />
                </linearGradient>
                <linearGradient id="astroRim" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#FFFFFF" />
                  <stop offset="100%" stop-color="#CFCBC0" />
                </linearGradient>
              </defs>

              <rect x="102" y="22" width="56" height="16" rx="8" fill="#334155" />
              <circle cx="130" cy="16" r="7.5" fill="#0A0C10" stroke="#94A3B8" stroke-width="2" />
              <circle cx="130" cy="16" r="2.5" fill="#10B981" />

              <rect
                x="48"
                y="36"
                width="164"
                height="174"
                rx="52"
                fill="url(#astroRim)"
                stroke="#B8B3A8"
                stroke-width="1.5"
              />
              <rect
                x="58"
                y="46"
                width="144"
                height="154"
                rx="44"
                fill="url(#astroChassis)"
              />

              <rect x="104" y="216" width="52" height="18" rx="9" fill="#0A0C10" />
            </svg>
          </div>

          <div class="layer-visor mascot-head preserve-3d absolute inset-0">
            <svg viewBox="0 0 260 280" class="w-full h-full" aria-hidden="true">
              <rect
                x="70"
                y="70"
                width="120"
                height="90"
                rx="30"
                fill="#0D1117"
                stroke="#334155"
                stroke-width="1.5"
              />
              <path
                d="M88 79 H154"
                stroke="#38BDF8"
                stroke-width="1.5"
                stroke-linecap="round"
                opacity="0.55"
              />
              <rect x="92" y="176" width="76" height="6" rx="3" fill="#1E293B" />
              <rect x="112" y="176" width="36" height="6" rx="3" fill="#E2E8F0" />
            </svg>
          </div>

          <div
            class="layer-eyes preserve-3d absolute inset-0 transition-transform duration-150 ease-out"
            [style.transform]="eyeTransform()"
          >
            <svg viewBox="0 0 260 280" class="w-full h-full" aria-hidden="true">
              <g class="eye-blink">
                <circle cx="104" cy="115" r="15" fill="#F8FAFC" />
                <circle cx="106" cy="115" r="6.5" fill="#0A0C10" />
                <circle cx="109" cy="111" r="2.3" fill="#FFFFFF" />

                <circle cx="156" cy="115" r="15" fill="#F8FAFC" />
                <circle cx="158" cy="115" r="6.5" fill="#0A0C10" />
                <circle cx="161" cy="111" r="2.3" fill="#FFFFFF" />
              </g>
            </svg>
          </div>

          <div class="layer-front preserve-3d absolute inset-0 pointer-events-none">
            <svg viewBox="0 0 260 280" class="w-full h-full" aria-hidden="true">
              <g class="mascot-arm" style="transform-origin: 214px 156px;">
                <rect
                  x="212"
                  y="118"
                  width="22"
                  height="52"
                  rx="11"
                  fill="#0A0C10"
                  stroke="#D8D4CA"
                  stroke-width="2"
                />
                <circle cx="223" cy="124" r="6" fill="#F8FAFC" />
              </g>

              <g class="mascot-emblem">
                <circle
                  cx="44"
                  cy="114"
                  r="12"
                  fill="#FFFFFF"
                  stroke="#0A0C10"
                  stroke-width="2"
                />
                <circle cx="44" cy="114" r="4.5" fill="#10B981" />
              </g>
            </svg>
          </div>
        </div>
      </div>

      <div class="absolute bottom-3.5 left-5 right-5 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400 pointer-events-none">
        <span>ASTRO-MEET · SFU</span>
        <span>WEBRTC · ADAPTIVE</span>
      </div>
    </div>
  `,
})
export class MascotStageComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly tiltX = signal(0);
  private readonly tiltY = signal(0);

  private readonly reducedMotion =
    isPlatformBrowser(this.platformId) &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  pointerTransform(): string {
    return `rotateX(${this.tiltX()}deg) rotateY(${this.tiltY()}deg)`;
  }

  eyeTransform(): string {
    const tx = this.tiltY() * 0.35;
    const ty = -this.tiltX() * 0.35;
    return `translateZ(84px) translate3d(${tx}px, ${ty}px, 0px)`;
  }

  onPointerMove(event: PointerEvent): void {
    if (this.reducedMotion || !isPlatformBrowser(this.platformId)) {
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    this.tiltY.set(Number((nx * 18).toFixed(2)));
    this.tiltX.set(Number((-ny * 14).toFixed(2)));
  }

  resetPointer(): void {
    this.tiltX.set(0);
    this.tiltY.set(0);
  }
}
