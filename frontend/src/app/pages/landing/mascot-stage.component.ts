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
        perspective: 1000px;
      }
      .preserve-3d {
        transform-style: preserve-3d;
      }
      .layer-back {
        transform: translateZ(-55px);
      }
      .layer-base {
        transform: translateZ(0px);
      }
      .layer-visor {
        transform: translateZ(34px);
      }
      .layer-eyes {
        transform: translateZ(62px);
      }
      .layer-front {
        transform: translateZ(88px);
      }
      .eye-blink {
        animation: relayBlink 5.5s ease-in-out infinite;
        transform-origin: center;
      }
      @keyframes relayBlink {
        0%,
        92%,
        100% {
          transform: scaleY(1);
        }
        96% {
          transform: scaleY(0.12);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .eye-blink {
          animation: none;
        }
      }
    `,
  ],
  template: `
    <div
      class="stage-perspective relative w-full h-[420px] sm:h-[480px] lg:h-[540px] flex items-center justify-center select-none overflow-hidden"
      (pointermove)="onPointerMove($event)"
      (pointerleave)="resetPointer()"
    >
      <div class="mascot-rings absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          class="signal-ring-1 absolute w-56 h-56 rounded-full border border-slate-300 opacity-0 scale-50"
        ></div>
        <div
          class="signal-ring-2 absolute w-80 h-80 rounded-full border border-slate-300/80 opacity-0 scale-50"
        ></div>
        <div
          class="signal-ring-3 absolute w-[420px] h-[420px] rounded-full border border-slate-200 opacity-0 scale-50"
        ></div>
      </div>

      <div class="mascot-call-pair absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          class="call-tile-left w-36 sm:w-44 h-28 sm:h-32 bg-white border border-slate-300 rounded-xl shadow-lg p-3 flex flex-col justify-between -translate-x-28 sm:-translate-x-36 opacity-0"
        >
          <div class="flex items-center justify-between">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span class="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Peer A
            </span>
          </div>
          <div class="flex items-center gap-2">
            <span class="w-7 h-7 rounded-full bg-slate-900 text-white text-[10px] font-semibold flex items-center justify-center">
              A
            </span>
            <span class="h-1.5 w-14 rounded-full bg-slate-200"></span>
          </div>
        </div>

        <div
          class="call-tile-right w-36 sm:w-44 h-28 sm:h-32 bg-slate-900 text-white border border-slate-800 rounded-xl shadow-lg p-3 flex flex-col justify-between translate-x-28 sm:translate-x-36 opacity-0"
        >
          <div class="flex items-center justify-between">
            <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span class="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Peer B
            </span>
          </div>
          <div class="flex items-center gap-2">
            <span class="w-7 h-7 rounded-full bg-white text-slate-900 text-[10px] font-semibold flex items-center justify-center">
              B
            </span>
            <span class="h-1.5 w-14 rounded-full bg-slate-700"></span>
          </div>
        </div>

        <div
          class="call-code-pill absolute bottom-12 sm:bottom-16 px-3.5 py-1.5 rounded-full bg-white border border-slate-300 shadow-md text-[11px] font-mono tracking-widest text-slate-800 opacity-0 scale-90"
        >
          PRIVATE · P2P
        </div>
      </div>

      <div
        class="mascot-pointer preserve-3d transition-transform duration-150 ease-out"
        [style.transform]="pointerTransform()"
      >
        <div class="mascot-rig preserve-3d relative w-56 h-64 sm:w-64 sm:h-72">
        <div class="layer-back preserve-3d absolute inset-0 flex items-center justify-center">
          <svg
            viewBox="0 0 240 260"
            class="w-full h-full drop-shadow-2xl"
            aria-hidden="true"
          >
            <ellipse cx="120" cy="236" rx="68" ry="12" fill="#0F172A" opacity="0.12" />
            <circle
              cx="120"
              cy="128"
              r="94"
              fill="none"
              stroke="#CBD5E1"
              stroke-width="1"
              stroke-dasharray="4 6"
            />
          </svg>
        </div>

        <div class="layer-base preserve-3d absolute inset-0">
          <svg viewBox="0 0 240 260" class="w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="relayChassis" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#1E293B" />
                <stop offset="100%" stop-color="#020617" />
              </linearGradient>
              <linearGradient id="relayRim" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#F8FAFC" />
                <stop offset="100%" stop-color="#CBD5E1" />
              </linearGradient>
            </defs>

            <rect
              x="92"
              y="18"
              width="56"
              height="16"
              rx="8"
              fill="#334155"
            />
            <circle cx="120" cy="14" r="7" fill="#0F172A" stroke="#94A3B8" stroke-width="2" />

            <rect
              x="44"
              y="32"
              width="152"
              height="162"
              rx="48"
              fill="url(#relayRim)"
              stroke="#94A3B8"
              stroke-width="1.5"
            />
            <rect
              x="54"
              y="42"
              width="132"
              height="142"
              rx="40"
              fill="url(#relayChassis)"
            />

            <rect
              x="96"
              y="200"
              width="48"
              height="18"
              rx="9"
              fill="#0F172A"
            />
          </svg>
        </div>

        <div class="layer-visor mascot-head preserve-3d absolute inset-0">
          <svg viewBox="0 0 240 260" class="w-full h-full" aria-hidden="true">
            <rect
              x="66"
              y="64"
              width="108"
              height="82"
              rx="28"
              fill="#0F172A"
              stroke="#475569"
              stroke-width="1.5"
            />
            <path
              d="M82 72 H142"
              stroke="#38BDF8"
              stroke-width="1.5"
              stroke-linecap="round"
              opacity="0.45"
            />
            <rect
              x="88"
              y="162"
              width="64"
              height="6"
              rx="3"
              fill="#334155"
            />
            <rect
              x="104"
              y="162"
              width="32"
              height="6"
              rx="3"
              fill="#E2E8F0"
            />
          </svg>
        </div>

        <div
          class="layer-eyes preserve-3d absolute inset-0 transition-transform duration-150 ease-out"
          [style.transform]="eyeTransform()"
        >
          <svg viewBox="0 0 240 260" class="w-full h-full" aria-hidden="true">
            <g class="eye-blink">
              <circle cx="96" cy="105" r="14" fill="#F8FAFC" />
              <circle cx="98" cy="105" r="6" fill="#0F172A" />
              <circle cx="101" cy="101" r="2.2" fill="#FFFFFF" />

              <circle cx="144" cy="105" r="14" fill="#F8FAFC" />
              <circle cx="146" cy="105" r="6" fill="#0F172A" />
              <circle cx="149" cy="101" r="2.2" fill="#FFFFFF" />
            </g>
          </svg>
        </div>

        <div class="layer-front preserve-3d absolute inset-0 pointer-events-none">
          <svg viewBox="0 0 240 260" class="w-full h-full" aria-hidden="true">
            <g class="mascot-arm" style="transform-origin: 196px 144px;">
              <rect
                x="194"
                y="112"
                width="20"
                height="48"
                rx="10"
                fill="#0F172A"
                stroke="#CBD5E1"
                stroke-width="2"
              />
              <circle cx="204" cy="116" r="6" fill="#E2E8F0" />
            </g>

            <g class="mascot-emblem">
              <circle
                cx="42"
                cy="106"
                r="11"
                fill="#FFFFFF"
                stroke="#0F172A"
                stroke-width="2"
              />
              <circle cx="42" cy="106" r="4" fill="#0F172A" />
            </g>
          </svg>
        </div>
        </div>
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
    return `translateZ(62px) translate3d(${tx}px, ${ty}px, 0px)`;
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
