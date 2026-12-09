import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { env } from '../core/env';
import { AuthService } from '../core/auth.service';
import { GoogleSignInDirective } from './google-signin.directive';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    GoogleSignInDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-[#F6F5F1] text-[#0A0C10] flex flex-col md:flex-row">
      <aside class="w-full md:w-64 md:fixed md:inset-y-0 md:left-0 bg-white border-b md:border-b-0 md:border-r border-[#E2DFD7] flex flex-col justify-between z-30">
        <div class="px-4 py-3 md:p-6 flex flex-wrap items-center justify-between gap-3 md:block">
          <a
            routerLink="/"
            class="inline-flex items-center gap-2.5 text-base font-semibold tracking-[-0.03em] text-[#0A0C10]"
          >
            <svg viewBox="0 0 28 28" class="w-7 h-7 shrink-0" aria-hidden="true">
              <rect width="28" height="28" rx="7" fill="#0A0C10" />
              <circle cx="14" cy="14" r="6.5" fill="none" stroke="#F6F5F1" stroke-width="1.5" />
              <circle cx="14" cy="14" r="2" fill="#10B981" />
            </svg>
            <div class="leading-none">
              <div>astro-meet</div>
              <div class="hidden md:block mt-1 text-[9px] font-mono uppercase tracking-[0.22em] text-[#5B616E] font-normal">
                Studio
              </div>
            </div>
          </a>

          <nav class="flex md:flex-col gap-1.5 md:mt-10">
            <a
              routerLink="/app"
              routerLinkActive="bg-[#F6F5F1] text-[#0A0C10] font-medium border-[#D8D4CA]"
              [routerLinkActiveOptions]="{ exact: true }"
              class="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm text-[#5B616E] border border-transparent hover:text-[#0A0C10] hover:bg-[#F6F5F1]/70 rounded-lg transition-colors"
            >
              <span class="hidden md:inline text-[10px] font-mono text-[#8C929E]">01</span>
              <span>Home</span>
            </a>
            <a
              routerLink="/broadcasts"
              routerLinkActive="bg-[#F6F5F1] text-[#0A0C10] font-medium border-[#D8D4CA]"
              class="flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm text-[#5B616E] border border-transparent hover:text-[#0A0C10] hover:bg-[#F6F5F1]/70 rounded-lg transition-colors"
            >
              <span class="hidden md:inline text-[10px] font-mono text-[#8C929E]">02</span>
              <span>Live</span>
              <span class="hidden md:inline">Broadcasts</span>
            </a>
          </nav>
        </div>

        <div class="px-4 py-2.5 md:p-6 border-t border-[#E2DFD7]">
          <div class="hidden md:block mb-3 text-[10px] font-mono uppercase tracking-[0.2em] text-[#8C929E]">
            Account
          </div>
          @if (!auth.checked()) {
            <div class="text-xs font-mono text-[#5B616E]">Checking session...</div>
          } @else {
            @if (auth.user(); as u) {
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  @if (u.avatarUrl) {
                    <img
                      [src]="u.avatarUrl"
                      [alt]="u.name"
                      referrerpolicy="no-referrer"
                      class="w-9 h-9 rounded-full border border-[#E2DFD7] object-cover shrink-0"
                    />
                  } @else {
                    <div class="w-9 h-9 rounded-full border border-[#E2DFD7] bg-[#F6F5F1] flex items-center justify-center text-xs font-semibold shrink-0">
                      {{ u.name.slice(0, 1).toUpperCase() }}
                    </div>
                  }
                  <div class="min-w-0">
                    <div class="text-sm font-medium text-[#0A0C10] truncate">
                      {{ u.name }}
                    </div>
                    <button
                      type="button"
                      (click)="auth.signOut()"
                      [disabled]="auth.loading()"
                      class="mt-0.5 text-[11px] font-mono uppercase tracking-wider text-[#5B616E] hover:text-[#0A0C10] cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </div>
            } @else {
              @if (hasGoogleClientId) {
                <div appGoogleSignIn [width]="206"></div>
              } @else {
                <div class="text-xs text-[#5B616E]">
                  Set GOOGLE_CLIENT_ID in frontend/.env
                </div>
              }
            }
          }
        </div>
      </aside>

      <main class="flex-1 md:pl-64 min-h-screen flex flex-col">
        <router-outlet />
      </main>
    </div>

    @if (auth.authPrompted() && !auth.user()) {
      <div class="fixed inset-0 z-50 bg-[#0A0C10]/45 flex items-center justify-center p-4">
        <div class="w-full max-w-sm bg-white border border-[#E2DFD7] rounded-2xl p-7 shadow-2xl">
          <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
            00 / Authentication
          </div>
          <h2 class="mt-2 text-xl font-semibold tracking-tight text-[#0A0C10]">
            Sign in with Google
          </h2>
          <p class="mt-1.5 text-sm text-[#5B616E] leading-relaxed">
            Verify your account to launch a private call or start a live broadcast.
          </p>

          @if (auth.error()) {
            <div class="mt-4 p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {{ auth.error() }}
            </div>
          }

          <div class="mt-6 flex flex-col items-start gap-4">
            @if (hasGoogleClientId) {
              <div appGoogleSignIn [width]="240"></div>
            } @else {
              <div class="text-xs text-[#5B616E]">
                Configure GOOGLE_CLIENT_ID in frontend/.env to sign in.
              </div>
            }
            <button
              type="button"
              (click)="auth.dismissPrompt()"
              class="text-xs font-mono uppercase tracking-wider text-[#5B616E] hover:text-[#0A0C10] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ShellComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly hasGoogleClientId = env.googleClientId.trim().length > 0;

  ngOnInit(): void {
    void this.auth.loadSession();
  }
}
