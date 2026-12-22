import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  DestroyRef,
  Directive,
  ElementRef,
  NgZone,
  PLATFORM_ID,
  inject,
  input,
} from '@angular/core';
import { env } from '../core/env';
import { AuthService } from '../core/auth.service';

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    use_fedcm_for_button: boolean;
    callback: (response: { credential?: string }) => void;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      width?: number;
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
    },
  ) => void;
}

interface GoogleWindow extends Window {
  google?: {
    accounts?: {
      id?: GoogleAccountsId;
    };
  };
}

@Directive({
  selector: '[appGoogleSignIn]',
  standalone: true,
})
export class GoogleSignInDirective implements AfterViewInit {
  private static initialized?: GoogleAccountsId;
  readonly width = input<number>(210);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const clientId = env.googleClientId.trim();
    if (!clientId) {
      return;
    }

    let rendered = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let gsiScript: HTMLScriptElement | null = null;

    const cleanup = () => {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (gsiScript) {
        gsiScript.removeEventListener('load', onScriptLoad);
        gsiScript = null;
      }
    };

    const tryRender = (): boolean => {
      if (rendered) {
        return true;
      }
      const win = window as GoogleWindow;
      const idApi = win.google?.accounts?.id;
      if (!idApi) {
        return false;
      }

      rendered = true;
      cleanup();

      // Google shares one configuration across all buttons on the page.
      if (GoogleSignInDirective.initialized !== idApi) {
        const zone = this.ngZone;
        const auth = this.auth;
        idApi.initialize({
          client_id: clientId,
          use_fedcm_for_button: true,
          callback: ({ credential }) => {
            if (credential) zone.run(() => void auth.signInWithGoogle(credential));
          },
        });
        GoogleSignInDirective.initialized = idApi;
      }

      this.el.nativeElement.innerHTML = '';
      idApi.renderButton(this.el.nativeElement, {
        theme: 'outline',
        size: 'medium',
        width: this.width(),
        text: 'signin_with',
      });

      return true;
    };

    const onScriptLoad = () => {
      tryRender();
    };

    if (tryRender()) {
      return;
    }

    gsiScript = document.querySelector<HTMLScriptElement>(
      'script[src*="accounts.google.com/gsi/client"]',
    );
    if (gsiScript) {
      gsiScript.addEventListener('load', onScriptLoad);
    }

    let attempts = 0;
    pollTimer = setInterval(() => {
      attempts += 1;
      if (tryRender() || attempts >= 100) {
        cleanup();
      }
    }, 100);

    this.destroyRef.onDestroy(cleanup);
  }
}
