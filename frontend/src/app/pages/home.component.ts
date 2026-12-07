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
    <div class="flex-1 flex flex-col items-center justify-center p-6 md:p-10">
      <div class="w-full max-w-4xl">
        @if (error()) {
          <div class="mb-4 px-4 py-3 text-sm text-red-700 bg-white border border-red-300 rounded-lg">
            {{ error() }}
          </div>
        }

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          <section class="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col justify-between">
            <div>
              <h2 class="text-base font-semibold text-[#0F172A]">
                Create Call
              </h2>
              <p class="mt-1.5 text-sm text-slate-600">
                Start a private WebRTC video call.
              </p>
            </div>

            <button
              type="button"
              (click)="startCall()"
              [disabled]="creatingCall() || creatingBroadcast()"
              class="mt-6 w-full px-4 py-2.5 text-sm font-medium bg-[#0F172A] text-white rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {{ creatingCall() ? 'Creating...' : 'Start Call' }}
            </button>
          </section>

          <section class="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col justify-between">
            <div>
              <h2 class="text-base font-semibold text-[#0F172A]">
                Broadcast
              </h2>
              <p class="mt-1.5 text-sm text-slate-600">
                Stream live for everyone to watch.
              </p>
              <input
                type="text"
                maxlength="80"
                [value]="broadcastTitle()"
                (input)="onTitleInput($event)"
                placeholder="Optional stream title"
                class="mt-4 w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#0F172A]"
              />
            </div>

            <button
              type="button"
              (click)="startBroadcast()"
              [disabled]="creatingCall() || creatingBroadcast()"
              class="mt-6 w-full px-4 py-2.5 text-sm font-medium bg-[#0F172A] text-white rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {{ creatingBroadcast() ? 'Starting...' : 'Go Live' }}
            </button>
          </section>

          <section class="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col justify-between">
            <form (submit)="joinWithCode($event)" class="flex flex-col justify-between h-full">
              <div>
                <h2 class="text-base font-semibold text-[#0F172A]">
                  Join with Code
                </h2>
                <p class="mt-1.5 text-sm text-slate-600">
                  Enter a room code to join.
                </p>
                <input
                  type="text"
                  [value]="roomCode()"
                  (input)="onCodeInput($event)"
                  placeholder="xxxx-xxxx"
                  autocomplete="off"
                  spellcheck="false"
                  class="mt-4 w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#0F172A]"
                />
                @if (codeError()) {
                  <p class="mt-1.5 text-xs text-red-600">{{ codeError() }}</p>
                }
              </div>

              <button
                type="submit"
                class="mt-6 w-full px-4 py-2.5 text-sm font-medium bg-white text-[#0F172A] border border-[#E2E8F0] rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Join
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
