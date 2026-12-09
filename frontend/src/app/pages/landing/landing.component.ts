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
  'STUDIO',
  'PRIVATE CALLS',
  'BROADCASTS',
  'WORKSPACE',
] as const;

@Component({
  selector: 'app-landing',
  imports: [RouterLink, MascotStageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #root class="min-h-screen bg-[#0A0C10] text-[#F6F5F1]">
      <header class="sticky top-0 z-40 bg-[#0A0C10] border-b border-[#222630]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            routerLink="/"
            class="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[#F6F5F1] shrink-0"
          >
            <svg viewBox="0 0 28 28" class="w-7 h-7" aria-hidden="true">
              <rect width="28" height="28" rx="7" fill="#F6F5F1" />
              <circle cx="14" cy="14" r="6.5" fill="none" stroke="#0A0C10" stroke-width="1.5" />
              <circle cx="14" cy="14" r="2" fill="#10B981" />
            </svg>
            <span class="tracking-[-0.03em] text-base">astro-meet</span>
          </a>

          <nav class="hidden lg:flex items-center gap-7 text-[11px] font-mono uppercase tracking-[0.18em] text-slate-400">
            <a href="#studio" class="hover:text-[#F6F5F1] transition-colors">Studio</a>
            <a href="#private-calls" class="hover:text-[#F6F5F1] transition-colors">Private Calls</a>
            <a href="#broadcasts" class="hover:text-[#F6F5F1] transition-colors">Broadcasts</a>
            <a href="#ledger" class="hover:text-[#F6F5F1] transition-colors">Protocol</a>
            <a routerLink="/broadcasts" class="hover:text-[#F6F5F1] transition-colors">Live Directory</a>
          </nav>

          <div class="flex items-center gap-2.5 sm:gap-3">
            <span class="hidden sm:inline-flex lg:hidden text-[11px] font-mono uppercase tracking-[0.18em] text-slate-400">
              0{{ activeChapter() }}/04 · {{ chapterLabel() }}
            </span>

            <a
              routerLink="/broadcasts"
              class="hidden sm:inline-flex px-4 py-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#F6F5F1] border border-[#2B313E] rounded-full hover:border-[#F6F5F1] transition-colors"
            >
              Watch Live
            </a>

            <a
              routerLink="/app"
              class="group inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-[11px] font-mono uppercase tracking-[0.14em] bg-[#F6F5F1] text-[#0A0C10] rounded-full hover:bg-white transition-colors"
            >
              <span>Launch App</span>
              <span class="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
            </a>

            <button
              type="button"
              (click)="toggleMobileMenu()"
              class="lg:hidden p-2 rounded-lg border border-[#2B313E] text-[#F6F5F1] cursor-pointer"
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
          <div class="lg:hidden border-t border-[#222630] bg-[#0A0C10] px-4 py-4 flex flex-col gap-3 text-xs font-mono uppercase tracking-[0.16em] text-slate-400">
            <a href="#studio" (click)="closeMobileMenu()" class="py-1 hover:text-[#F6F5F1]">01 · Studio</a>
            <a href="#private-calls" (click)="closeMobileMenu()" class="py-1 hover:text-[#F6F5F1]">02 · Private Calls</a>
            <a href="#broadcasts" (click)="closeMobileMenu()" class="py-1 hover:text-[#F6F5F1]">03 · Broadcasts</a>
            <a href="#ledger" (click)="closeMobileMenu()" class="py-1 hover:text-[#F6F5F1]">04 · Protocol Ledger</a>
            <a routerLink="/broadcasts" (click)="closeMobileMenu()" class="py-1 text-emerald-400">Live Directory →</a>
          </div>
        }

        <div class="h-[2px] w-full bg-[#1C2029] overflow-hidden">
          <div class="scroll-progress h-full w-full bg-[#10B981] origin-left scale-x-0"></div>
        </div>
      </header>

      <section id="studio" class="border-b border-[#222630]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-20 pb-14 sm:pb-24">
          <div class="flex flex-wrap items-center justify-between gap-4 pb-8 border-b border-[#222630]">
            <div class="inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.22em] text-slate-400">
              <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>Browser-Native WebRTC Studio</span>
            </div>
            <div class="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-500">
              Angular 19 · NestJS 11 · LiveKit SFU · Neon
            </div>
          </div>

          <h1 class="mt-10 sm:mt-14 text-5xl sm:text-7xl lg:text-[6.25rem] font-semibold tracking-[-0.045em] leading-[0.92] text-[#F6F5F1] max-w-5xl">
            Calls &amp; live rooms, without the noise.
          </h1>

          <div class="mt-10 sm:mt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <p class="lg:col-span-6 text-base sm:text-xl text-slate-300 leading-relaxed max-w-xl">
              Start an encrypted 1080p private call with an unpredictable room code, or broadcast live to open audiences with host-only publishing.
            </p>
            <div class="lg:col-span-6 flex flex-wrap lg:justify-end items-center gap-3">
              <a
                routerLink="/app"
                class="group inline-flex items-center gap-2 px-6 py-3.5 text-xs font-mono uppercase tracking-[0.14em] bg-[#F6F5F1] text-[#0A0C10] rounded-full hover:bg-white transition-colors"
              >
                <span>Open Studio</span>
                <span class="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
              </a>
              <a
                routerLink="/broadcasts"
                class="px-6 py-3.5 text-xs font-mono uppercase tracking-[0.14em] text-[#F6F5F1] border border-[#2B313E] rounded-full hover:border-[#F6F5F1] transition-colors"
              >
                Watch Live
              </a>
            </div>
          </div>
        </div>
      </section>

      <section
        #storySection
        class="bg-[#F6F5F1] text-[#0A0C10] border-b border-[#DFDCD3]"
      >
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div class="lg:col-span-6 sticky top-16 lg:static z-10 pt-4 lg:pt-0 bg-[#F6F5F1] lg:bg-transparent">
            <div #mascotPin class="lg:min-h-[calc(100vh-4rem)] flex flex-col justify-center py-2 lg:py-8">
              <div class="mb-3 flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.2em] text-[#5B616E]">
                <span>CH. 0{{ activeChapter() }} / 04</span>
                <span class="text-[#0A0C10]">{{ chapterLabel() }}</span>
              </div>
              <app-mascot-stage class="w-full" />
            </div>
          </div>

          <div class="lg:col-span-6">
            <article class="chapter-block min-h-[52vh] lg:min-h-[86vh] flex flex-col justify-center py-10 lg:py-20">
              <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
                01 / Instant Entry
              </div>
              <h2 class="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
                Zero installs. Direct browser media.
              </h2>
              <p class="mt-4 text-base text-[#5B616E] leading-relaxed max-w-lg">
                Sign in with Google to create calls or broadcasts in one click. Sessions are backed by 32-byte opaque SHA-256 tokens in Neon PostgreSQL—no JWTs, instant revocation.
              </p>
            </article>

            <article id="private-calls" class="chapter-block min-h-[52vh] lg:min-h-[86vh] flex flex-col justify-center py-10 lg:py-20 border-t border-[#DFDCD3]">
              <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
                02 / Private Calls
              </div>
              <h2 class="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
                Cryptographic rooms with lens switching.
              </h2>
              <p class="mt-4 text-base text-[#5B616E] leading-relaxed max-w-lg">
                Unbiased <code class="font-mono text-sm text-[#0A0C10]">crypto.randomBytes</code> mints an 8-character <code class="font-mono text-sm text-[#0A0C10]">xxxx-xxxx</code> code. Switch between front, back, 0.6x, and 5x cameras on supported devices with mirrored front preview.
              </p>
            </article>

            <article id="broadcasts" class="chapter-block min-h-[52vh] lg:min-h-[86vh] flex flex-col justify-center py-10 lg:py-20 border-t border-[#DFDCD3]">
              <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
                03 / Public Broadcasts
              </div>
              <h2 class="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
                One host stage. Open guest viewing.
              </h2>
              <p class="mt-4 text-base text-[#5B616E] leading-relaxed max-w-lg">
                Anyone can watch live streams without an account while the backend enforces <code class="font-mono text-sm text-[#0A0C10]">canPublish: false</code> on viewer tokens and routes media through LiveKit Cloud at 1080p30 with 540p/720p simulcast.
              </p>
            </article>

            <article class="chapter-block min-h-[52vh] lg:min-h-[86vh] flex flex-col justify-center py-10 lg:py-20 border-t border-[#DFDCD3]">
              <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
                04 / Workspace
              </div>
              <h2 class="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
                Three actions. Nothing extra.
              </h2>
              <p class="mt-4 text-base text-[#5B616E] leading-relaxed max-w-lg">
                Create Call, Go Live, or Join with Code from a distraction-free workspace, or browse active public streams in the live directory.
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
        </div>
      </section>

      <section id="ledger" class="bg-[#0A0C10] text-[#F6F5F1] border-b border-[#222630]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div class="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 border-b border-[#222630]">
            <div>
              <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-slate-400">
                Protocol &amp; Security Ledger
              </div>
              <h2 class="mt-3 text-3xl sm:text-5xl font-semibold tracking-[-0.035em]">
                Stateless API. Durable state.
              </h2>
            </div>
            <span class="text-xs font-mono uppercase tracking-[0.18em] text-slate-500">
              End-to-End Typed Stack
            </span>
          </div>

          <div class="divide-y divide-[#222630]">
            <div class="py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
              <div class="md:col-span-2 text-xs font-mono text-emerald-400">01 / AUTH</div>
              <div class="md:col-span-4 text-lg sm:text-xl font-medium">Opaque Cookie Sessions</div>
              <div class="md:col-span-6 text-sm text-slate-400 leading-relaxed">
                Google ID tokens verified via <code class="font-mono text-slate-200">google-auth-library</code>, stored as SHA-256 hashes in Neon <code class="font-mono text-slate-200">sessions</code> with <code class="font-mono text-slate-200">HttpOnly</code> + <code class="font-mono text-slate-200">SameSite=Lax</code> cookies.
              </div>
            </div>

            <div class="py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
              <div class="md:col-span-2 text-xs font-mono text-emerald-400">02 / GUARD</div>
              <div class="md:col-span-4 text-lg sm:text-xl font-medium">Origin CSRF &amp; Rate Limits</div>
              <div class="md:col-span-6 text-sm text-slate-400 leading-relaxed">
                Helmet headers, strict CORS, normalized <code class="font-mono text-slate-200">Origin</code> verification on state-changing <code class="font-mono text-slate-200">POST</code> routes, and <code class="font-mono text-slate-200">ThrottlerGuard</code> against brute force.
              </div>
            </div>

            <div class="py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
              <div class="md:col-span-2 text-xs font-mono text-emerald-400">03 / MEDIA</div>
              <div class="md:col-span-4 text-lg sm:text-xl font-medium">LiveKit Adaptive SFU</div>
              <div class="md:col-span-6 text-sm text-slate-400 leading-relaxed">
                1080p30 capture at 3.5 Mbps with 540p/720p simulcast layers, dynacast, and signed <code class="font-mono text-slate-200">room_finished</code> webhooks to mark ended rooms offline.
              </div>
            </div>

            <div class="py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline">
              <div class="md:col-span-2 text-xs font-mono text-emerald-400">04 / DATA</div>
              <div class="md:col-span-4 text-lg sm:text-xl font-medium">Kysely + Neon PostgreSQL</div>
              <div class="md:col-span-6 text-sm text-slate-400 leading-relaxed">
                Zero-ORM parameterized SQL via Kysely over pooled SSL connections, indexed on <code class="font-mono text-slate-200">token_hash</code> and live broadcasts.
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer class="bg-[#F6F5F1] text-[#0A0C10]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 border-b border-[#DFDCD3] flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div>
            <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              Start Now
            </div>
            <h2 class="mt-3 text-4xl sm:text-6xl font-semibold tracking-[-0.04em] leading-none">
              Ready when you are.
            </h2>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <a
              routerLink="/app"
              class="group inline-flex items-center gap-2 px-6 py-3.5 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 transition-colors"
            >
              <span>Open App</span>
              <span class="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
            </a>
            <a
              routerLink="/broadcasts"
              class="px-6 py-3.5 text-xs font-mono uppercase tracking-[0.14em] bg-white text-[#0A0C10] border border-[#D8D4CA] rounded-full hover:border-[#0A0C10] transition-colors"
            >
              Watch Live
            </a>
          </div>
        </div>

        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
          <div class="lg:col-span-5">
            <a routerLink="/" class="inline-flex items-center gap-2.5 text-base font-semibold tracking-[-0.03em] text-[#0A0C10]">
              <svg viewBox="0 0 28 28" class="w-7 h-7" aria-hidden="true">
                <rect width="28" height="28" rx="7" fill="#0A0C10" />
                <circle cx="14" cy="14" r="6.5" fill="none" stroke="#F6F5F1" stroke-width="1.5" />
                <circle cx="14" cy="14" r="2" fill="#10B981" />
              </svg>
              <span>astro-meet</span>
            </a>
            <p class="mt-3 text-sm text-[#5B616E] leading-relaxed max-w-sm">
              Minimal, high-scale WebRTC video calls and live public broadcasts built with Angular 19, NestJS 11, Kysely, Neon, and LiveKit.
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
              <li><a href="#studio" class="hover:text-[#0A0C10] transition-colors">Studio</a></li>
              <li><a href="#private-calls" class="hover:text-[#0A0C10] transition-colors">Private Calls</a></li>
              <li><a href="#broadcasts" class="hover:text-[#0A0C10] transition-colors">Broadcasts</a></li>
              <li><a href="#ledger" class="hover:text-[#0A0C10] transition-colors">Protocol</a></li>
            </ul>
          </div>

          <div class="lg:col-span-3">
            <div class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8C929E]">
              Guarantees
            </div>
            <ul class="mt-4 space-y-2.5 text-xs font-mono text-[#5B616E]">
              <li>SHA-256 Opaque Sessions</li>
              <li>Crypto-Random Room Codes</li>
              <li>2h Scoped SFU Tokens</li>
              <li>Rate-Limited Auth &amp; Join</li>
            </ul>
          </div>
        </div>

        <div class="border-t border-[#DFDCD3]">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-[11px] font-mono uppercase tracking-[0.18em] text-[#5B616E]">
            <span>astro-meet · Studio WebRTC</span>
            <span>Angular 19 · NestJS 11 · Kysely · Neon · LiveKit</span>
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
            trigger: rootEl,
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
