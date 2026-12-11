import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';

const ROOM_CODE_REGEX = /^[a-z0-9]{4}-[a-z0-9]{4}$/;

@Component({
  selector: 'app-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex-1 flex flex-col items-center justify-center p-6 md:p-12">
      <div class="w-full max-w-5xl">
        <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              Workspace
            </div>
            <h1 class="mt-2 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] text-[#0A0C10]">
              Start or join a room.
            </h1>
          </div>
          <div class="text-[11px] font-mono uppercase tracking-[0.18em] text-[#8C929E]">
            WebRTC · Self-hosted signaling
          </div>
        </div>

        @if (error()) {
          <div class="mb-5 px-4 py-3 text-sm text-red-700 bg-white border border-red-300 rounded-xl">
            {{ error() }}
          </div>
        }

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          <section class="group bg-white border border-[#E2DFD7] hover:border-[#0A0C10] rounded-2xl p-7 flex flex-col justify-between transition-colors duration-200">
            <div>
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8C929E]">
                  01 / Private
                </span>
                <svg viewBox="0 0 24 24" class="w-5 h-5 text-[#0A0C10]" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <rect x="3" y="6" width="12" height="12" rx="2.5" />
                  <path d="M15 10l6-3v10l-6-3z" />
                </svg>
              </div>
              <h2 class="mt-6 text-xl font-semibold tracking-tight text-[#0A0C10]">
                Create Call
              </h2>
              <p class="mt-2 text-sm text-[#5B616E] leading-relaxed">
                Start an invite-only WebRTC video call protected by an unpredictable code.
              </p>
            </div>

            <button
              type="button"
              (click)="startCall()"
              [disabled]="creatingCall() || creatingBroadcast()"
              class="mt-8 w-full px-5 py-3 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <span>{{ creatingCall() ? 'Creating...' : 'Start Call' }}</span>
              <span>→</span>
            </button>
          </section>

          <section class="group bg-white border border-[#E2DFD7] hover:border-[#0A0C10] rounded-2xl p-7 flex flex-col justify-between transition-colors duration-200">
            <div>
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8C929E]">
                  02 / Public
                </span>
                <svg viewBox="0 0 24 24" class="w-5 h-5 text-[#0A0C10]" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <circle cx="12" cy="12" r="2.5" />
                  <path d="M16.24 7.76a6 6 0 010 8.48M7.76 16.24a6 6 0 010-8.48" />
                  <path d="M19.07 4.93a10 10 0 010 14.14M4.93 19.07a10 10 0 010-14.14" />
                </svg>
              </div>
              <h2 class="mt-6 text-xl font-semibold tracking-tight text-[#0A0C10]">
                Broadcast
              </h2>
              <p class="mt-2 text-sm text-[#5B616E] leading-relaxed">
                Go live for everyone to watch with host-only publishing.
              </p>
              <input
                type="text"
                maxlength="80"
                [value]="broadcastTitle()"
                (input)="onTitleInput($event)"
                placeholder="Optional stream title"
                class="mt-5 w-full px-3.5 py-2.5 text-sm bg-[#F6F5F1] border border-[#E2DFD7] rounded-xl text-[#0A0C10] placeholder:text-[#8C929E] focus:outline-none focus:bg-white focus:border-[#0A0C10] transition-colors"
              />
            </div>

            <button
              type="button"
              (click)="startBroadcast()"
              [disabled]="creatingCall() || creatingBroadcast()"
              class="mt-8 w-full px-5 py-3 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <span>{{ creatingBroadcast() ? 'Starting...' : 'Go Live' }}</span>
              <span>→</span>
            </button>
          </section>

          <section class="group bg-white border border-[#E2DFD7] hover:border-[#0A0C10] rounded-2xl p-7 flex flex-col justify-between transition-colors duration-200">
            <form (submit)="joinWithCode($event)" class="flex flex-col justify-between h-full">
              <div>
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8C929E]">
                    03 / Direct
                  </span>
                  <svg viewBox="0 0 24 24" class="w-5 h-5 text-[#0A0C10]" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                    <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
                    <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
                  </svg>
                </div>
                <h2 class="mt-6 text-xl font-semibold tracking-tight text-[#0A0C10]">
                  Join with Code
                </h2>
                <p class="mt-2 text-sm text-[#5B616E] leading-relaxed">
                  Enter an 8-character room code to enter immediately.
                </p>
                <input
                  type="text"
                  [value]="roomCode()"
                  (input)="onCodeInput($event)"
                  placeholder="xxxx-xxxx"
                  autocomplete="off"
                  spellcheck="false"
                  class="mt-5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F6F5F1] border border-[#E2DFD7] rounded-xl text-[#0A0C10] placeholder:text-[#8C929E] focus:outline-none focus:bg-white focus:border-[#0A0C10] transition-colors"
                />
                @if (codeError()) {
                  <p class="mt-2 text-xs text-red-600">{{ codeError() }}</p>
                }
              </div>

              <button
                type="submit"
                class="mt-8 w-full px-5 py-3 text-xs font-mono uppercase tracking-[0.14em] bg-white text-[#0A0C10] border border-[#D8D4CA] rounded-full hover:border-[#0A0C10] hover:bg-[#F6F5F1] transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Join</span>
                <span>→</span>
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  `,
})
export class HomeComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly broadcastTitle = signal('');
  readonly roomCode = signal('');
  readonly codeError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly creatingCall = signal(false);
  readonly creatingBroadcast = signal(false);

  onTitleInput(event: Event): void {
    this.broadcastTitle.set((event.target as HTMLInputElement).value);
  }

  onCodeInput(event: Event): void {
    this.roomCode.set((event.target as HTMLInputElement).value);
    if (this.codeError()) {
      this.codeError.set(null);
    }
  }

  async startCall(): Promise<void> {
    this.error.set(null);
    await this.auth.loadSession();
    if (!this.auth.user()) {
      this.auth.promptSignIn();
      return;
    }

    this.creatingCall.set(true);
    try {
      const res = await firstValueFrom(this.api.createCall());
      await this.router.navigate(['/room', res.room.code]);
    } catch {
      this.error.set('Could not create call. Please try again.');
    } finally {
      this.creatingCall.set(false);
    }
  }

  async startBroadcast(): Promise<void> {
    this.error.set(null);
    await this.auth.loadSession();
    if (!this.auth.user()) {
      this.auth.promptSignIn();
      return;
    }

    this.creatingBroadcast.set(true);
    try {
      const res = await firstValueFrom(
        this.api.createBroadcast(this.broadcastTitle()),
      );
      await this.router.navigate(['/room', res.room.code]);
    } catch {
      this.error.set('Could not start broadcast. Please try again.');
    } finally {
      this.creatingBroadcast.set(false);
    }
  }

  joinWithCode(event: Event): void {
    event.preventDefault();
    const normalized = this.roomCode().trim().toLowerCase();
    if (!ROOM_CODE_REGEX.test(normalized)) {
      this.codeError.set('Enter a valid xxxx-xxxx code.');
      return;
    }
    this.codeError.set(null);
    void this.router.navigate(['/room', normalized]);
  }
}
