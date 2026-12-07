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
      <header class="sticky top-0 z-40 bg-[#F6F5F1]/90 backdrop-blur-md border-b border-[#E2DFD7]">
        <div class="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <a
            routerLink="/"
            class="inline-flex items-center gap-3 text-sm font-semibold tracking-tight text-[#0A0C10]"
          >
            <svg viewBox="0 0 28 28" class="w-7 h-7" aria-hidden="true">
              <rect width="28" height="28" rx="7" fill="#0A0C10" />
              <circle cx="14" cy="14" r="6.5" fill="none" stroke="#F6F5F1" stroke-width="1.5" />
              <circle cx="14" cy="14" r="2" fill="#10B981" />
            </svg>
            <span class="tracking-[-0.03em] text-base">astro-meet</span>
          </a>

          <div class="hidden sm:flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.2em] text-[#5B616E]">
            <span>CH. 0{{ activeChapter() }} / 04</span>
            <span class="text-[#C8C3B8]">—</span>
            <span class="text-[#0A0C10]">{{ chapterLabel() }}</span>
          </div>

          <a
            routerLink="/app"
            class="group inline-flex items-center gap-2 px-5 py-2 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 transition-colors"
          >
            <span>Launch App</span>
            <span class="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
          </a>
        </div>
        <div class="h-[2px] w-full bg-[#E2DFD7] overflow-hidden">
          <div class="scroll-progress h-full w-full bg-[#0A0C10] origin-left scale-x-0"></div>
        </div>
      </header>

      <section
        #storySection
        class="relative max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
      >
        <div class="lg:col-span-7 lg:order-2 sticky top-16 lg:static z-10 pt-4 lg:pt-0 bg-[#F6F5F1] lg:bg-transparent">
          <div #mascotPin class="lg:min-h-[calc(100vh-4rem)] flex items-center justify-center py-2 lg:py-8">
            <app-mascot-stage class="w-full" />
          </div>
        </div>

        <div class="lg:col-span-5 lg:order-1">
          <article class="chapter-block min-h-[60vh] lg:min-h-[92vh] flex flex-col justify-center py-12 lg:py-20">
            <div class="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>01 / Direct Video</span>
            </div>
            <h1 class="mt-5 text-5xl sm:text-6xl xl:text-7xl font-semibold tracking-[-0.045em] leading-[0.94] text-[#0A0C10]">
              Calls &amp; live rooms, zero friction.
            </h1>
            <p class="mt-6 text-base sm:text-lg text-[#5B616E] leading-relaxed max-w-md">
              Launch a private WebRTC call or open a public broadcast in one click. Pure browser studio with no downloads.
            </p>
            <div class="scroll-cue mt-12 inline-flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              <span class="w-8 h-px bg-[#C8C3B8]"></span>
              <span>Scroll to explore</span>
            </div>
          </article>

          <article class="chapter-block min-h-[60vh] lg:min-h-[92vh] flex flex-col justify-center py-12 lg:py-20 border-t border-[#E2DFD7] lg:border-t-0">
            <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              02 / Private Calls
            </div>
            <h2 class="mt-5 text-4xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
              Invite-only rooms locked by crypto code.
            </h2>
            <p class="mt-5 text-base text-[#5B616E] leading-relaxed max-w-md">
              Every call mints an unpredictable room code and short-lived credentials scoped strictly to verified participants.
            </p>
          </article>

          <article class="chapter-block min-h-[60vh] lg:min-h-[92vh] flex flex-col justify-center py-12 lg:py-20 border-t border-[#E2DFD7] lg:border-t-0">
            <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              03 / Public Broadcasts
            </div>
            <h2 class="mt-5 text-4xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
              One stage, scaled to every viewer.
            </h2>
            <p class="mt-5 text-base text-[#5B616E] leading-relaxed max-w-md">
              Stream live with adaptive SFU routing and guest viewing while publishing stays locked exclusively to the host.
            </p>
          </article>

          <article class="chapter-block min-h-[60vh] lg:min-h-[92vh] flex flex-col justify-center py-12 lg:py-24 border-t border-[#E2DFD7] lg:border-t-0">
            <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              04 / Workspace
            </div>
            <h2 class="mt-5 text-4xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.02] text-[#0A0C10]">
              Enter the studio.
            </h2>
            <p class="mt-5 text-base text-[#5B616E] leading-relaxed max-w-md">
              Start a room immediately or tune into live public broadcasts right now.
            </p>
            <div class="mt-9 flex flex-wrap items-center gap-3">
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

      <footer class="border-t border-[#E2DFD7] bg-[#F6F5F1]">
        <div class="max-w-7xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-[11px] font-mono uppercase tracking-[0.18em] text-[#5B616E]">
          <span>astro-meet</span>
          <span>WebRTC · LiveKit SFU · Google Identity</span>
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
}
