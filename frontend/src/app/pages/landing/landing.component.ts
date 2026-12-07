import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MascotStageComponent } from './mascot-stage.component';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, MascotStageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #root class="min-h-screen bg-white text-[#0F172A]">
      <header class="sticky top-0 z-40 bg-white/90 backdrop-blur-sm border-b border-slate-200">
        <div class="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <a
            routerLink="/"
            class="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-[#0F172A]"
          >
            <span class="w-6 h-6 border border-[#0F172A] flex items-center justify-center text-xs font-bold">
              R
            </span>
            <span>astro-meet</span>
          </a>

          <a
            routerLink="/app"
            class="px-4 py-2 text-sm font-medium bg-[#0F172A] text-white rounded-md hover:bg-slate-800 transition-colors"
          >
            Launch App
          </a>
        </div>
      </header>

      <section
        #storySection
        class="relative max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div class="lg:col-span-7 lg:order-2 sticky top-16 lg:static z-10 bg-white/95 lg:bg-transparent">
          <div #mascotPin class="py-4 lg:py-0 lg:min-h-[calc(100vh-4rem)] flex items-center justify-center">
            <app-mascot-stage class="w-full" />
          </div>
        </div>

        <div class="lg:col-span-5 lg:order-1">
          <article class="min-h-[55vh] lg:min-h-[88vh] flex flex-col justify-center py-12 lg:py-20">
            <p class="text-xs font-mono uppercase tracking-[0.2em] text-slate-500">
              01 / Direct Video
            </p>
            <h1 class="mt-4 text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-[-0.04em] leading-[1.02] text-[#0F172A]">
              Calls and live rooms without friction.
            </h1>
            <p class="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-md">
              Launch a private WebRTC call or open a public broadcast in seconds. No downloads, no noise.
            </p>
            <div class="scroll-cue mt-10 inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-slate-400">
              <span class="w-5 h-px bg-slate-300"></span>
              <span>Scroll to explore</span>
            </div>
          </article>

          <article class="min-h-[55vh] lg:min-h-[88vh] flex flex-col justify-center py-12 lg:py-20">
            <p class="text-xs font-mono uppercase tracking-[0.2em] text-slate-500">
              02 / Private Calls
            </p>
            <h2 class="mt-4 text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-tight text-[#0F172A]">
              Invite-only rooms locked by cryptographic code.
            </h2>
            <p class="mt-4 text-base text-slate-600 leading-relaxed max-w-md">
              Every private call mints an unpredictable room code and short-lived participant credentials scoped strictly to your conversation.
            </p>
          </article>

          <article class="min-h-[55vh] lg:min-h-[88vh] flex flex-col justify-center py-12 lg:py-20">
            <p class="text-xs font-mono uppercase tracking-[0.2em] text-slate-500">
              03 / Public Broadcasts
            </p>
            <h2 class="mt-4 text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-tight text-[#0F172A]">
              One stage, scaled to every viewer.
            </h2>
            <p class="mt-4 text-base text-slate-600 leading-relaxed max-w-md">
              Stream live to open audiences with adaptive SFU routing and guest viewing while keeping publishing locked strictly to the host.
            </p>
          </article>

          <article class="min-h-[55vh] lg:min-h-[88vh] flex flex-col justify-center py-12 lg:py-24">
            <p class="text-xs font-mono uppercase tracking-[0.2em] text-slate-500">
              04 / Workspace
            </p>
            <h2 class="mt-4 text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-tight text-[#0F172A]">
              Ready when you are.
            </h2>
            <p class="mt-4 text-base text-slate-600 leading-relaxed max-w-md">
              Start a room with one click or tune in to active public broadcasts right now.
            </p>
            <div class="mt-8 flex flex-wrap items-center gap-3">
              <a
                routerLink="/app"
                class="px-5 py-2.5 text-sm font-medium bg-[#0F172A] text-white rounded-md hover:bg-slate-800 transition-colors"
              >
                Open App
              </a>
              <a
                routerLink="/broadcasts"
                class="px-5 py-2.5 text-sm font-medium bg-white text-[#0F172A] border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
              >
                Watch Live
              </a>
            </div>
          </article>
        </div>
      </section>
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
        if (enablePin) {
          ScrollTrigger.create({
            trigger: storyEl,
            start: 'top top+=64',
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
          { rotateY: -12, rotateX: 6, scale: 0.96 },
          { rotateY: 0, rotateX: 0, scale: 1, duration: 0.15, ease: 'none' },
          0,
        )
          .fromTo(
            '.mascot-arm',
            { rotate: -26 },
            { rotate: 16, duration: 0.12, ease: 'none' },
            0,
          )
          .to('.mascot-arm', { rotate: -14, duration: 0.13, ease: 'none' }, 0.12)
          .to('.scroll-cue', { opacity: 0, y: -12, duration: 0.12 }, 0.08)
          .to(
            '.mascot-rig',
            { rotateY: 16, rotateX: -5, scale: 0.94, duration: 0.25 },
            0.25,
          )
          .to('.mascot-arm', { rotate: 0, duration: 0.15 }, 0.25)
          .fromTo(
            '.call-tile-left',
            { x: -120, opacity: 0 },
            { x: -16, opacity: 1, duration: 0.18 },
            0.28,
          )
          .fromTo(
            '.call-tile-right',
            { x: 120, opacity: 0 },
            { x: 16, opacity: 1, duration: 0.18 },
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
            { rotateY: 0, rotateX: 8, scale: 0.88, duration: 0.25 },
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
            { scale: 1.4, opacity: 0.5, duration: 0.22 },
            0.62,
          )
          .to(
            ['.signal-ring-1', '.signal-ring-2', '.signal-ring-3'],
            { opacity: 0.2, scale: 1.65, duration: 0.15 },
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
