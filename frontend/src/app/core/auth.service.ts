import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { User } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private sessionPromise: Promise<void> | null = null;

  readonly user = signal<User | null>(null);
  readonly loading = signal(false);
  readonly checked = signal(false);
  readonly authPrompted = signal(false);
  readonly error = signal<string | null>(null);

  loadSession(): Promise<void> {
    if (this.checked()) {
      return Promise.resolve();
    }
    if (this.sessionPromise) {
      return this.sessionPromise;
    }

    this.sessionPromise = (async () => {
      try {
        const res = await firstValueFrom(this.api.me());
        this.user.set(res.user);
      } catch {
        this.user.set(null);
      } finally {
        this.checked.set(true);
        this.sessionPromise = null;
      }
    })();

    return this.sessionPromise;
  }

  async signInWithGoogle(idToken: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.api.authGoogle(idToken));
      this.user.set(res.user);
      this.checked.set(true);
      this.authPrompted.set(false);
    } catch {
      this.error.set('Sign-in failed. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }

  async signOut(): Promise<void> {
    this.loading.set(true);
    try {
      await firstValueFrom(this.api.logout());
    } catch {
    } finally {
      this.user.set(null);
      this.loading.set(false);
    }
  }

  clearUser(): void {
    this.user.set(null);
  }

  promptSignIn(): void {
    this.error.set(null);
    this.authPrompted.set(true);
  }

  dismissPrompt(): void {
    this.error.set(null);
    this.authPrompted.set(false);
  }
}
