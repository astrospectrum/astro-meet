import {
  ChangeDetectionStrategy,
  Component,
  inject, ElementRef, viewChild,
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
    <main class="wrap desk">
      <small><i class="dot"></i> Dashboard</small>
      <h1>Let’s <em>connect.</em></h1>
      @if(error()){<p class="warn" role="alert">{{error()}}</p>}
      <div class="panels">
        <article class="panel blue">
          <small>01 / Private</small><div class="rings" aria-hidden="true"></div>
          <h2>Video call</h2><p>Invite people with a room code.</p>
          <button class="pill paper" (click)="startCall()" [disabled]="creatingCall()">{{ creatingCall() ? 'Starting…' : 'Start a call' }} <span>↗</span></button>
        </article>
        <article class="panel ink">
          <small>02 / Public</small><div class="rings radio" aria-hidden="true"></div>
          <h2>Broadcast</h2><p>Anyone with the link can watch.</p>
          <form (submit)="$event.preventDefault(); startBroadcast()">
            <input aria-label="Broadcast title" placeholder="Title (optional)" maxlength="80" [value]="broadcastTitle()" (input)="onTitleInput($event)">
            <button class="pill paper" [disabled]="creatingBroadcast()">{{creatingBroadcast() ? 'Starting…' : 'Go live'}} ↗</button>
          </form>
        </article>
      </div>
      <section id="join">
        <h2>Have a code?</h2>
        <form (submit)="joinWithCode($event)">
          <input #codeInput aria-label="Room code" placeholder="xxxx-xxxx" [value]="roomCode()" (input)="onCodeInput($event)" autocapitalize="off">
          <button class="pill ink">Join room →</button>
        </form>
      </section>
      @if(codeError()){<p class="warn" role="alert">{{codeError()}}</p>}
    </main>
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

  private codeInput = viewChild.required<ElementRef<HTMLInputElement>>('codeInput');
  ngAfterViewInit() {
    if (location.hash === '#join') this.codeInput().nativeElement.focus();
  }

  onTitleInput(event: Event): void {
    this.broadcastTitle.set((event.target as HTMLInputElement).value);
  }

  onCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const clean = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
    let digits = clean(input.value).slice(0, 8);
    let position = clean(input.value.slice(0, input.selectionStart ?? input.value.length)).length;
    // Backspacing over the automatic separator should erase the preceding character.
    if ((event as InputEvent).inputType === 'deleteContentBackward' &&
        this.roomCode().includes('-') && !input.value.includes('-') && position === 4 &&
        digits === clean(this.roomCode())) {
      digits = digits.slice(0, 3) + digits.slice(4);
      position--;
    }
    const code = digits.length < 4 ? digits : digits.slice(0, 4) + '-' + digits.slice(4);
    const caret = position >= 4 ? position + 1 : position;
    input.value = code;
    input.setSelectionRange(caret, caret);
    this.roomCode.set(code);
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
