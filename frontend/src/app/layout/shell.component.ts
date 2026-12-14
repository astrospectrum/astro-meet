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
      <a class="brand" routerLink="/" aria-label="Astro Meet home"><i></i>astro meet</a>
      <nav><a routerLink="/app" routerLinkActive="active">Dashboard</a><a routerLink="/broadcasts" routerLinkActive="active">Broadcasts</a></nav>
      @if(auth.user(); as user) {
        <div class="account"><span>{{ user.name }}</span><button (click)="auth.signOut()" [disabled]="auth.loading()">Sign out</button></div>
      } @else {
        <button class="pill ink" (click)="auth.promptSignIn()">Sign in ↗</button>
      }
    </header>
    <router-outlet/>
    @if(auth.authPrompted() && !auth.user()){
      <div class="veil" (keydown.escape)="auth.dismissPrompt()">
        <section class="dialog" role="dialog" aria-modal="true" aria-label="Sign in">
          <small>Astro meet / Account</small>
          <h2>Sign <em>in.</em></h2>
          <p>Use Google to start a call or host a broadcast.</p>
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
  readonly auth = inject(AuthService);
  readonly hasGoogleClientId = env.googleClientId.trim().length > 0;

  ngOnInit(): void {
    void this.auth.loadSession();
  }
}
