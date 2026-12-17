import { ThemeService } from '../core/theme.service';
import { LandingComponent } from './landing/landing.component';
import { ActivatedRoute } from '@angular/router';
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
  imports: [LandingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if(theme.orbit() && rootPage && !editing){
      <app-landing/>
    } @else {
    <main class="wrap desk">
      @if(theme.orbit()){
        <small><i class="dot"></i> Dashboard</small>
        <h1>Let’s <em>connect.</em></h1>
      }
      <section id="join">
        @if(theme.orbit()){<h2>Have a code?</h2>}
        @else {<h1>Join a room</h1><p>Enter the code shared by your host.</p>}
        <form (submit)="joinWithCode($event)">
          <input #codeInput aria-label="Room code" placeholder="Room code" [value]="roomCode()" (input)="onCodeInput($event)" autocapitalize="off" autocomplete="off" spellcheck="false" [attr.aria-invalid]="!!codeError()">
          <button class="pill blue">Join room</button>
        </form>
        @if(codeError()){<p class="warn" role="alert">{{codeError()}}</p>}
      </section>
      @if(error()){<p class="warn" role="alert">{{error()}}</p>}
      <div class="panels">
        <article class="panel" [class.blue]="theme.orbit()">
          @if(theme.orbit()){<small>01 / Private</small><div class="rings"></div>}
          <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/></svg>
          <h2>{{theme.orbit() ? 'Video call' : 'Private video call'}}</h2>
          <p>Talk with up to 4 people, including you. Share the room code to invite others.</p>
          <button class="pill outline" (click)="startCall()" [disabled]="creatingCall()">{{creatingCall() ? 'Starting…' : 'Start a call'}}</button>
        </article>
        <article class="panel" [class.ink]="theme.orbit()">
          @if(theme.orbit()){<small>02 / Public</small><div class="rings radio"></div>}
          <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/></svg>
          <h2>{{theme.orbit() ? 'Broadcast' : 'Public broadcast'}}</h2>
          <p>Anyone can watch. Preview your camera and screen before you go live.</p>
          <form (submit)="$event.preventDefault(); startBroadcast()">
            <input aria-label="Broadcast title" placeholder="Title (optional)" maxlength="80" [value]="broadcastTitle()" (input)="onTitleInput($event)">
            <button class="pill outline">Open studio</button>
          </form>
        </article>
      </div>
    </main>
    }
  `,
})
export class HomeComponent {
  readonly theme = inject(ThemeService);
  protected editing = false;
  readonly rootPage = inject(ActivatedRoute).snapshot.routeConfig?.path === '';
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly broadcastTitle = signal('');
  readonly roomCode = signal('');
  readonly codeError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly creatingCall = signal(false);

  private codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');
  ngAfterViewInit() {
    if (location.hash === '#join') this.codeInput()?.nativeElement.focus();
  }

  onTitleInput(event: Event): void {
    this.editing = true;
    this.broadcastTitle.set((event.target as HTMLInputElement).value);
  }

  onCodeInput(event: Event): void {
    this.editing = true;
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

    await this.router.navigate(['/room/new'], {state:{title:this.broadcastTitle().trim()}});
  }

  joinWithCode(event: Event): void {
    event.preventDefault();
    const normalized = this.roomCode().trim().toLowerCase();
    if (!ROOM_CODE_REGEX.test(normalized)) {
      this.codeError.set('Enter 8 letters or numbers, for example abcd-1234.');
      return;
    }
    this.codeError.set(null);
    void this.router.navigate(['/room', normalized]);
  }
}
