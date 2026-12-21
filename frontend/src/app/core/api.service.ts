import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { env } from './env';
import {
  AuthResponse,
  BroadcastsResponse,
  JoinResponse,
  OkResponse,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = env.apiUrl.replace(/\/+$/, '');

  private creator?: { code: string; key: string };

  constructor() {
    // Keep the key out of invite URLs and storage while active. Opening a tab
    // can copy sessionStorage from its opener. Only restore on a page reload.
    const slot = 'astro.callCreator';
    try {
      const saved = sessionStorage.getItem(slot);
      sessionStorage.removeItem(slot);
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      if (saved && nav?.type === 'reload') this.creator = JSON.parse(saved);
    } catch { /* Storage may be disabled. */ }
    window.addEventListener('pagehide', () => {
      try {
        if (this.creator) sessionStorage.setItem(slot, JSON.stringify(this.creator));
      } catch { /* In-memory hosting still works. */ }
    });
  }

  private callProof(code: string) {
    return this.creator?.code === code ? { callHostKey: this.creator.key } : {};
  }

  authGoogle(idToken: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(
      `${this.baseUrl}/auth/google`,
      { idToken },
      { withCredentials: true },
    );
  }

  logout(): Observable<OkResponse> {
    return this.http.post<OkResponse>(
      `${this.baseUrl}/auth/logout`,
      {},
      { withCredentials: true },
    ).pipe(tap(() => { this.creator = undefined; }));
  }

  me(): Observable<AuthResponse> {
    return this.http.get<AuthResponse>(`${this.baseUrl}/auth/me`, {
      withCredentials: true,
    });
  }

  createCall(): Observable<JoinResponse> {
    return this.http.post<JoinResponse & { callHostKey: string }>(
      `${this.baseUrl}/rooms/call`,
      {},
      { withCredentials: true },
    ).pipe(tap(({ room, callHostKey }) => {
      this.creator = { code: room.code, key: callHostKey };
    }));
  }

  createBroadcast(title?: string): Observable<JoinResponse> {
    return this.http.post<JoinResponse>(
      `${this.baseUrl}/rooms/broadcast`,
      { title: title?.trim() || undefined },
      { withCredentials: true },
    );
  }

  listBroadcasts(limit = 20, offset = 0): Observable<BroadcastsResponse> {
    const params = new HttpParams()
      .set('limit', String(limit))
      .set('offset', String(offset));
    return this.http.get<BroadcastsResponse>(
      `${this.baseUrl}/rooms/broadcasts`,
      { params, withCredentials: true },
    );
  }

  joinRoom(code: string): Observable<JoinResponse> {
    return this.http.post<JoinResponse>(
      `${this.baseUrl}/rooms/${encodeURIComponent(code)}/join`,
      this.callProof(code),
      { withCredentials: true },
    );
  }

  endRoom(code: string): Observable<OkResponse> {
    return this.http.post<OkResponse>(
      `${this.baseUrl}/rooms/${encodeURIComponent(code)}/end`,
      this.callProof(code),
      { withCredentials: true },
    ).pipe(tap(() => {
      if (this.creator?.code === code) this.creator = undefined;
    }));
  }
}
