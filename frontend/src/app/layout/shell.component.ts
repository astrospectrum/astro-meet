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
    <div class="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col md:flex-row">
      <aside class="w-full md:w-64 md:fixed md:inset-y-0 md:left-0 bg-white border-b md:border-b-0 md:border-r border-[#E2E8F0] flex flex-col justify-between z-30">
        <div class="px-4 py-3 md:p-5 flex items-center justify-between md:block">
          <a
            routerLink="/"
            class="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-[#0F172A]"
          >
            <span class="w-6 h-6 border border-[#0F172A] flex items-center justify-center text-xs font-bold">
              R
            </span>
            <span>astro-meet</span>
          </a>

          <nav class="flex md:flex-col gap-1 md:mt-8">
            <a
              routerLink="/app"
              routerLinkActive="bg-slate-100 text-[#0F172A] font-medium"
              [routerLinkActiveOptions]="{ exact: true }"
              class="px-3 py-2 text-sm text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 rounded-md transition-colors"
            >
              Home
            </a>
            <a
              routerLink="/broadcasts"
              routerLinkActive="bg-slate-100 text-[#0F172A] font-medium"
              class="px-3 py-2 text-sm text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 rounded-md transition-colors"
            >
              Live Broadcasts
            </a>
          </nav>
        </div>

        <div class="px-4 py-3 md:p-5 border-t border-[#E2E8F0]">
          @if (!auth.checked()) {
            <div class="text-xs text-slate-500">Checking session...</div>
          } @else {
            @if (auth.user(); as u) {
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  @if (u.avatarUrl) {
                    <img
                      [src]="u.avatarUrl"
                      [alt]="u.name"
                      referrerpolicy="no-referrer"
                      class="w-8 h-8 rounded-full border border-[#E2E8F0] object-cover shrink-0"
                    />
                  } @else {
                    <div class="w-8 h-8 rounded-full border border-[#E2E8F0] bg-slate-100 flex items-center justify-center text-xs font-semibold shrink-0">
                      {{ u.name.slice(0, 1).toUpperCase() }}
                    </div>
                  }
                  <div class="min-w-0">
                    <div class="text-sm font-medium text-[#0F172A] truncate">
                      {{ u.name }}
                    </div>
                    <button
                      type="button"
                      (click)="auth.signOut()"
                      [disabled]="auth.loading()"
                      class="text-xs text-slate-500 hover:text-[#0F172A] underline underline-offset-2 cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </div>
            } @else {
              @if (hasGoogleClientId) {
                <div appGoogleSignIn [width]="208"></div>
              } @else {
                <div class="text-xs text-slate-500">
                  Set googleClientId in environment.ts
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
      <div class="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
        <div class="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-lg p-6">
          <h2 class="text-base font-semibold text-[#0F172A]">Sign in required</h2>
          <p class="mt-1.5 text-sm text-slate-600">
            Sign in with Google to start a private call or public broadcast.
          </p>

          @if (auth.error()) {
            <div class="mt-3 p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded">
              {{ auth.error() }}
            </div>
          }

          <div class="mt-5 flex flex-col items-start gap-4">
            @if (hasGoogleClientId) {
              <div appGoogleSignIn [width]="240"></div>
            } @else {
              <div class="text-xs text-slate-500">
                Configure googleClientId in environment.ts to sign in.
              </div>
            }
            <button
              type="button"
              (click)="auth.dismissPrompt()"
              class="text-xs text-slate-600 hover:text-[#0F172A] cursor-pointer"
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
