import { ApplicationRef, Injectable, inject, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly app = inject(ApplicationRef);
  private readonly root = document.documentElement;
  readonly orbit = signal(this.root.dataset['theme'] === 'orbit');
  private transition?: ViewTransition;
  private requested = this.orbit();

  select(orbit: boolean, event: MouseEvent) {
    if (this.requested === orbit) return;
    this.requested = orbit;
    this.transition?.skipTransition();
    const apply = () => {
      if (this.requested !== orbit) return;
      const theme = orbit ? 'orbit' : 'simple';
      this.root.dataset['theme'] = theme;
      this.orbit.set(orbit);
      try {
        localStorage.setItem('astro-theme', theme);
      } catch {
        /* Private browsing */
      }
      this.app.tick();
    };

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply();
      return;
    }

    // Leave real-time video running and animate only the room controls.
    if (document.querySelector('.studio') || !document.startViewTransition) {
      apply();
      if (!document.querySelector('.studio')) {
        document.querySelector('app-shell')?.animate(
          [
            { opacity: 0.5, transform: 'translateY(5px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 320, easing: 'ease-out' },
        );
      }
      return;
    }

    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    this.root.style.setProperty('--reveal-x', x + 'px');
    this.root.style.setProperty('--reveal-y', y + 'px');
    this.root.style.setProperty(
      '--reveal-size',
      Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 'px',
    );
    this.transition = document.startViewTransition(apply);
    void this.transition.ready.catch(() => {});
  }
}
