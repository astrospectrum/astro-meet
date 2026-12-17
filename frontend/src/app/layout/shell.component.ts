import { ThemeService } from '../core/theme.service';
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
    <header class="wrap bar shell">
      <a class="brand" routerLink="/" aria-label="Astro Meet home"><i></i>{{theme.orbit()?'astro meet':'Astro Meet'}}</a>
      <nav><a routerLink="/app" routerLinkActive="active">{{theme.orbit()?'Dashboard':'Home'}}</a><a routerLink="/broadcasts" routerLinkActive="active">{{theme.orbit()?'Broadcasts':'Live broadcasts'}}</a></nav>
      <div class="theme-picker" role="group" aria-label="Theme" [class.orbit-selected]="theme.orbit()">
        <button type="button" [attr.aria-pressed]="!theme.orbit()" (click)="theme.select(false,$event)">Simple</button>
        <button type="button" [attr.aria-pressed]="theme.orbit()" (click)="theme.select(true,$event)">Orbit</button>
      </div>
      @if(auth.user(); as user) {
        <div class="account"><span>{{ user.name }}</span><button (click)="auth.signOut()" [disabled]="auth.loading()">Sign out</button></div>
      } @else {
        <button class="pill ink" (click)="auth.promptSignIn()">Sign in</button>
      }
    </header>
    <router-outlet/>
    @if(auth.authPrompted() && !auth.user()){
      <div class="veil" (keydown.escape)="auth.dismissPrompt()">
        <section class="dialog" role="dialog" aria-modal="true" aria-label="Sign in">
          <h2>Sign in to Astro Meet</h2>
          <p>Use your Google account to join a private call or host a session.</p>
          @if(auth.error()){<p class="warn">{{auth.error()}}</p>}
          @if(hasGoogleClientId){<div appGoogleSignIn [width]="240"></div>}
          @else {<p>Google sign-in is unavailable.</p>}
          <button class="textlink" (click)="auth.dismissPrompt()">Cancel</button>
        </section>
      </div>
    }
  `,
})
export class ShellComponent implements OnInit {
  readonly theme = inject(ThemeService);
  readonly auth = inject(AuthService);
  readonly hasGoogleClientId = env.googleClientId.trim().length > 0;

  ngOnInit(): void {
    void this.auth.loadSession();
  }
}
