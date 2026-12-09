import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MascotStageComponent } from './mascot-stage.component';

const CHAPTER_LABELS = [
  'INTRO',
  'PRIVATE CALLS',
  'BROADCASTS',
  'WORKSPACE',
] as const;

@Component({
  selector: 'app-landing',
  imports: [RouterLink, MascotStageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #root class="min-h-screen bg-[#F6F5F1] text-[#0A0C10]">
      <header class="sticky top-0 z-40 bg-[#F6F5F1]/92 backdrop-blur-md border-b border-[#E2DFD7]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            routerLink="/"
            class="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[#0A0C10] shrink-0"
          >
            <svg viewBox="0 0 28 28" class="w-7 h-7" aria-hidden="true">
              <rect width="28" height="28" rx="7" fill="#0A0C10" />
              <circle cx="14" cy="14" r="6.5" fill="none" stroke="#F6F5F1" stroke-width="1.5" />
              <circle cx="14" cy="14" r="2" fill="#10B981" />
            </svg>
            <span class="tracking-[-0.03em] text-base">astro-meet</span>
          </a>

          <nav class="hidden lg:flex items-center gap-7 text-xs font-mono uppercase tracking-[0.16em] text-[#5B616E]">
            <a href="#overview" class="hover:text-[#0A0C10] transition-colors">Overview</a>
            <a href="#private-calls" class="hover:text-[#0A0C10] transition-colors">Private Calls</a>
            <a href="#broadcasts" class="hover:text-[#0A0C10] transition-colors">Broadcasts</a>
            <a href="#architecture" class="hover:text-[#0A0C10] transition-colors">Architecture</a>
            <a routerLink="/broadcasts" class="hover:text-[#0A0C10] transition-colors">Live Directory</a>
          </nav>

          <div class="flex items-center gap-2.5 sm:gap-3">
            <div class="hidden sm:flex lg:hidden items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[#5B616E]">
              <span>0{{ activeChapter() }}/04</span>
              <span>{{ chapterLabel() }}</span>
            </div>

            <a
              routerLink="/broadcasts"
              class="hidden sm:inline-flex px-4 py-2 text-xs font-mono uppercase tracking-[0.14em] bg-white text-[#0A0C10] border border-[#D8D4CA] rounded-full hover:border-[#0A0C10] transition-colors"
            >
              Watch Live
            </a>

            <a
              routerLink="/app"
              class="group inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 transition-colors"
            >
              <span>Launch App</span>
              <span class="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
            </a>

            <button
              type="button"
              (click)="toggleMobileMenu()"
              class="lg:hidden p-2 rounded-lg border border-[#D8D4CA] bg-white text-[#0A0C10] cursor-pointer"
              aria-label="Toggle navigation"
            >
              <svg viewBox="0 0 20 20" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8">
                @if (mobileMenuOpen()) {
                  <path d="M5 5l10 10M15 5L5 15" />
                } @else {
                  <path d="M3 6h14M3 10h14M3 14h14" />
                }
              </svg>
            </button>
          </div>
        </div>

        @if (mobileMenuOpen()) {
          <div class="lg:hidden border-t border-[#E2DFD7] bg-[#F6F5F1] px-4 py-4 flex flex-col gap-3 text-xs font-mono uppercase tracking-[0.16em] text-[#5B616E]">
            <a href="#overview" (click)="closeMobileMenu()" class="py-1 hover:text-[#0A0C10]">01 · Overview</a>
            <a href="#private-calls" (click)="closeMobileMenu()" class="py-1 hover:text-[#0A0C10]">02 · Private Calls</a>
            <a href="#broadcasts" (click)="closeMobileMenu()" class="py-1 hover:text-[#0A0C10]">03 · Broadcasts</a>
            <a href="#architecture" (click)="closeMobileMenu()" class="py-1 hover:text-[#0A0C10]">04 · Architecture</a>
            <a routerLink="/broadcasts" (click)="closeMobileMenu()" class="py-1 text-[#0A0C10]">Watch Live Directory →</a>
          </div>
        }

        <div class="h-[2px] w-full bg-[#E2DFD7] overflow-hidden">
          <div class="scroll-progress h-full w-full bg-[#0A0C10] origin-left scale-x-0"></div>
        </div>
      </header>

      <section
        #storySection
        class="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
      >
        <div class="lg:col-span-7 lg:order-2 sticky top-16 lg:static z-10 pt-3 lg:pt-0 bg-[#F6F5F1] lg:bg-transparent">
          <div #mascotPin class="lg:min-h-[calc(100vh-4rem)] flex items-center justify-center py-2 lg:py-8">
            <app-mascot-stage class="w-full" />
          </div>
        </div>

        <div class="lg:col-span-5 lg:order-1">
          <article id="overview" class="chapter-block min-h-[55vh] lg:min-h-[92vh] flex flex-col justify-center py-10 lg:py-20">
            <div class="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>01 / Direct WebRTC Studio</span>
            </div>
            <h1 class="mt-5 text-4xl sm:text-6xl xl:text-7xl font-semibold tracking-[-0.045em] leading-[0.94] text-[#0A0C10]">
              Calls &amp; live rooms, zero friction.
            </h1>
            <p class="mt-5 sm:mt-6 text-base sm:text-lg text-[#5B616E] leading-relaxed max-w-md">
              Launch an invite-only 1080p WebRTC call or open a public broadcast in one click. Pure browser studio with no downloads or plugins.
            </p>
            <div class="mt-7 flex flex-wrap items-center gap-3">
              <a
                routerLink="/app"
                class="group inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 transition-colors"
              >
                <span>Open Studio</span>
                <span class="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
              </a>
              <a
                routerLink="/broadcasts"
                class="px-5 py-2.5 text-xs font-mono uppercase tracking-[0.14em] bg-white text-[#0A0C10] border border-[#D8D4CA] rounded-full hover:border-[#0A0C10] transition-colors"
              >
                Live Streams
              </a>
            </div>
            <div class="scroll-cue mt-10 inline-flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              <span class="w-8 h-px bg-[#C8C3B8]"></span>
              <span>Scroll to explore</span>
            </div>
          </article>

          <article id="private-calls" class="chapter-block min-h-[55vh] lg:min-h-[92vh] flex flex-col justify-center py-10 lg:py-20 border-t border-[#E2DFD7] lg:border-t-0">
            <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              02 / Private Calls
            </div>
            <h2 class="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
              Invite-only rooms locked by crypto code.
            </h2>
            <p class="mt-4 text-base text-[#5B616E] leading-relaxed max-w-md">
              Every private call mints an unpredictable room code via cryptographic randomness and issues 2-hour credentials scoped strictly to verified Google accounts.
            </p>
            <ul class="mt-6 space-y-2 text-xs font-mono text-[#5B616E]">
              <li>· 8-character unbiased room code</li>
              <li>· Multi-camera &amp; lens switching on mobile</li>
              <li>· Instant mute, camera toggle &amp; copy code</li>
            </ul>
          </article>

          <article id="broadcasts" class="chapter-block min-h-[55vh] lg:min-h-[92vh] flex flex-col justify-center py-10 lg:py-20 border-t border-[#E2DFD7] lg:border-t-0">
            <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              03 / Public Broadcasts
            </div>
            <h2 class="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
              One stage, scaled to every viewer.
            </h2>
            <p class="mt-4 text-base text-[#5B616E] leading-relaxed max-w-md">
              Stream live to open audiences with LiveKit adaptive simulcast routing. Guests watch instantly with zero sign-up while publishing stays locked to the host.
            </p>
            <ul class="mt-6 space-y-2 text-xs font-mono text-[#5B616E]">
              <li>· Server-enforced canPublish: false for viewers</li>
              <li>· 1080p capture with 540p/720p simulcast floor</li>
              <li>· Automatic room cleanup via signed webhooks</li>
            </ul>
          </article>

          <article class="chapter-block min-h-[55vh] lg:min-h-[92vh] flex flex-col justify-center py-10 lg:py-24 border-t border-[#E2DFD7] lg:border-t-0">
            <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              04 / Workspace
            </div>
            <h2 class="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
              Enter the studio.
            </h2>
            <p class="mt-4 text-base text-[#5B616E] leading-relaxed max-w-md">
              Create a private call, start a public stream, or join with a code in seconds.
            </p>
            <div class="mt-8 flex flex-wrap items-center gap-3">
              <a
                routerLink="/app"
                class="group inline-flex items-center gap-2 px-6 py-3 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 transition-colors"
              >
                <span>Open App</span>
                <span class="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
              </a>
              <a
                routerLink="/broadcasts"
                class="px-6 py-3 text-xs font-mono uppercase tracking-[0.14em] bg-white text-[#0A0C10] border border-[#D8D4CA] rounded-full hover:border-[#0A0C10] transition-colors"
              >
                Watch Live
              </a>
            </div>
          </article>
        </div>
      </section>

      <section id="architecture" class="border-t border-[#E2DFD7] bg-white">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div class="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 border-b border-[#E2DFD7]">
            <div>
              <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
                Engineered For Scale
              </div>
              <h2 class="mt-3 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] text-[#0A0C10]">
                Built stateless from database to edge.
              </h2>
            </div>
            <p class="text-sm sm:text-base text-[#5B616E] max-w-md leading-relaxed">
              No in-memory session maps, no JWT lock-in, and no client bloat. Every layer is designed for horizontal scale and strict isolation.
            </p>
          </div>

          <div class="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
            <article class="bg-[#F6F5F1] border border-[#E2DFD7] rounded-2xl p-7 flex flex-col justify-between">
              <div>
                <div class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#5B616E]">
                  01 / Security
                </div>
                <h3 class="mt-4 text-xl font-semibold tracking-tight text-[#0A0C10]">
                  Opaque Cookie Sessions
                </h3>
                <p class="mt-2.5 text-sm text-[#5B616E] leading-relaxed">
                  Google ID tokens are verified server-side and exchanged for 32-byte random tokens stored as SHA-256 hashes in Neon PostgreSQL with instant logout revocation.
                </p>
              </div>
              <div class="mt-6 pt-4 border-t border-[#E2DFD7] text-[11px] font-mono text-[#0A0C10]">
                HttpOnly · SameSite=Lax · Origin CSRF
              </div>
            </article>

            <article class="bg-[#F6F5F1] border border-[#E2DFD7] rounded-2xl p-7 flex flex-col justify-between">
              <div>
                <div class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#5B616E]">
                  02 / Media Pipeline
                </div>
                <h3 class="mt-4 text-xl font-semibold tracking-tight text-[#0A0C10]">
                  LiveKit Adaptive SFU
                </h3>
                <p class="mt-2.5 text-sm text-[#5B616E] leading-relaxed">
                  1080p capture with simulcast layers, dynacast, and adaptive streaming ensures crisp playback across mobile and desktop without overloading host upload.
                </p>
              </div>
              <div class="mt-6 pt-4 border-t border-[#E2DFD7] text-[11px] font-mono text-[#0A0C10]">
                1080p30 · Simulcast · Signed Webhooks
              </div>
            </article>

            <article class="bg-[#F6F5F1] border border-[#E2DFD7] rounded-2xl p-7 flex flex-col justify-between">
              <div>
                <div class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#5B616E]">
                  03 / Stack
                </div>
                <h3 class="mt-4 text-xl font-semibold tracking-tight text-[#0A0C10]">
                  Typed End-to-End
                </h3>
                <p class="mt-2.5 text-sm text-[#5B616E] leading-relaxed">
                  Angular 19 standalone signals on the client, NestJS 11 + Kysely SQL query builder on the API, and Neon serverless Postgres for durable state.
                </p>
              </div>
              <div class="mt-6 pt-4 border-t border-[#E2DFD7] text-[11px] font-mono text-[#0A0C10]">
                Angular 19 · NestJS 11 · Kysely · Neon
              </div>
            </article>
          </div>
        </div>
      </section>

      <footer class="border-t border-[#E2DFD7] bg-[#F6F5F1]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
          <div class="lg:col-span-5">
            <a routerLink="/" class="inline-flex items-center gap-2.5 text-base font-semibold tracking-[-0.03em] text-[#0A0C10]">
              <svg viewBox="0 0 28 28" class="w-7 h-7" aria-hidden="true">
                <rect width="28" height="28" rx="7" fill="#0A0C10" />
                <circle cx="14" cy="14" r="6.5" fill="none" stroke="#F6F5F1" stroke-width="1.5" />
                <circle cx="14" cy="14" r="2" fill="#10B981" />
              </svg>
              <span>astro-meet</span>
            </a>
            <p class="mt-4 text-sm text-[#5B616E] leading-relaxed max-w-sm">
              Minimalist, high-scale WebRTC video calls and live public broadcasts engineered for speed, privacy, and clarity.
            </p>
          </div>

          <div class="lg:col-span-2">
            <div class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8C929E]">
              Workspace
            </div>
            <ul class="mt-4 space-y-2.5 text-sm text-[#5B616E]">
              <li><a routerLink="/app" class="hover:text-[#0A0C10] transition-colors">Create Call</a></li>
              <li><a routerLink="/app" class="hover:text-[#0A0C10] transition-colors">Start Broadcast</a></li>
              <li><a routerLink="/broadcasts" class="hover:text-[#0A0C10] transition-colors">Live Directory</a></li>
            </ul>
          </div>

          <div class="lg:col-span-2">
            <div class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8C929E]">
              Sections
            </div>
            <ul class="mt-4 space-y-2.5 text-sm text-[#5B616E]">
              <li><a href="#overview" class="hover:text-[#0A0C10] transition-colors">Overview</a></li>
              <li><a href="#private-calls" class="hover:text-[#0A0C10] transition-colors">Private Calls</a></li>
              <li><a href="#broadcasts" class="hover:text-[#0A0C10] transition-colors">Public Broadcasts</a></li>
              <li><a href="#architecture" class="hover:text-[#0A0C10] transition-colors">Architecture</a></li>
            </ul>
          </div>

          <div class="lg:col-span-3">
            <div class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8C929E]">
              Security Guarantees
            </div>
            <ul class="mt-4 space-y-2.5 text-xs font-mono text-[#5B616E]">
              <li>SHA-256 Opaque Sessions</li>
              <li>Crypto-Random Room Codes</li>
              <li>2h Room-Scoped SFU Tokens</li>
              <li>Rate-Limited Auth &amp; Join</li>
            </ul>
          </div>
        </div>

        <div class="border-t border-[#E2DFD7]">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-[11px] font-mono uppercase tracking-[0.18em] text-[#5B616E]">
            <span>astro-meet · Studio WebRTC</span>
            <span>Angular 19 · NestJS 11 · LiveKit · Neon</span>
          </div>
        </div>
      </footer>
    </div>
  `,
})
export class LandingComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly root = viewChild<ElementRef<HTMLElement>>('root');
  private readonly storySection =
    viewChild<ElementRef<HTMLElement>>('storySection');
  private readonly mascotPin = viewChild<ElementRef<HTMLElement>>('mascotPin');

  readonly activeChapter = signal(1);
  readonly mobileMenuOpen = signal(false);
  readonly chapterLabel = computed(
    () => CHAPTER_LABELS[this.activeChapter() - 1] ?? CHAPTER_LABELS[0],
  );

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      const rootEl = this.root()?.nativeElement;
      const storyEl = this.storySection()?.nativeElement;
      const pinEl = this.mascotPin()?.nativeElement;
      if (!rootEl || !storyEl || !pinEl) {
        return;
      }

      gsap.registerPlugin(ScrollTrigger);

      const mm = gsap.matchMedia();

      const buildTimeline = (enablePin: boolean) => {
        gsap.to('.scroll-progress', {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: storyEl,
            start: 'top top',
            end: 'bottom bottom',
            scrub: true,
          },
        });

        const chapters = gsap.utils.toArray<HTMLElement>('.chapter-block');
        chapters.forEach((chapter, idx) => {
          ScrollTrigger.create({
            trigger: chapter,
            start: 'top center',
            end: 'bottom center',
            onEnter: () => this.activeChapter.set(idx + 1),
            onEnterBack: () => this.activeChapter.set(idx + 1),
          });
        });

        if (enablePin) {
          ScrollTrigger.create({
            trigger: storyEl,
            start: 'top top+=66',
            end: 'bottom bottom',
            pin: pinEl,
            pinSpacing: false,
          });
        }

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: storyEl,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 1,
          },
        });

        tl.fromTo(
          '.mascot-rig',
          { rotateY: -14, rotateX: 8, scale: 0.95 },
          { rotateY: 0, rotateX: 0, scale: 1, duration: 0.15, ease: 'none' },
          0,
        )
          .fromTo(
            '.mascot-arm',
            { rotate: -28 },
            { rotate: 18, duration: 0.12, ease: 'none' },
            0,
          )
          .to('.mascot-arm', { rotate: -14, duration: 0.13, ease: 'none' }, 0.12)
          .to('.scroll-cue', { opacity: 0, y: -14, duration: 0.12 }, 0.06)
          .to(
            '.mascot-rig',
            { rotateY: 18, rotateX: -5, scale: 0.92, duration: 0.25 },
            0.25,
          )
          .to('.mascot-arm', { rotate: 0, duration: 0.15 }, 0.25)
          .fromTo(
            '.call-tile-left',
            { x: -170, opacity: 0 },
            { x: -92, opacity: 1, duration: 0.18 },
            0.28,
          )
          .fromTo(
            '.call-tile-right',
            { x: 170, opacity: 0 },
            { x: 92, opacity: 1, duration: 0.18 },
            0.28,
          )
          .fromTo(
            '.call-code-pill',
            { scale: 0.85, opacity: 0, y: 12 },
            { scale: 1, opacity: 1, y: 0, duration: 0.15 },
            0.34,
          )
          .to(
            ['.call-tile-left', '.call-tile-right', '.call-code-pill'],
            { opacity: 0, scale: 0.92, duration: 0.12 },
            0.5,
          )
          .to(
            '.mascot-rig',
            { rotateY: 0, rotateX: 8, scale: 0.86, duration: 0.25 },
            0.5,
          )
          .fromTo(
            '.signal-ring-1',
            { scale: 0.45, opacity: 0 },
            { scale: 1.25, opacity: 0.9, duration: 0.2 },
            0.54,
          )
          .fromTo(
            '.signal-ring-2',
            { scale: 0.45, opacity: 0 },
            { scale: 1.35, opacity: 0.7, duration: 0.22 },
            0.58,
          )
          .fromTo(
            '.signal-ring-3',
            { scale: 0.45, opacity: 0 },
            { scale: 1.4, opacity: 0.55, duration: 0.22 },
            0.62,
          )
          .to(
            ['.signal-ring-1', '.signal-ring-2', '.signal-ring-3'],
            { opacity: 0.22, scale: 1.65, duration: 0.15 },
            0.78,
          )
          .to(
            '.mascot-rig',
            { rotateY: 0, rotateX: 0, scale: 1, duration: 0.22 },
            0.78,
          );
      };

      mm.add('(min-width: 1024px)', () => {
        const ctx = gsap.context(() => buildTimeline(true), rootEl);
        return () => ctx.revert();
      });

      mm.add('(max-width: 1023px)', () => {
        const ctx = gsap.context(() => buildTimeline(false), rootEl);
        return () => ctx.revert();
      });

      this.destroyRef.onDestroy(() => {
        mm.revert();
        for (const trigger of ScrollTrigger.getAll()) {
          trigger.kill();
        }
      });
    });
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }
}
