import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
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
    );
  }

  me(): Observable<AuthResponse> {
    return this.http.get<AuthResponse>(`${this.baseUrl}/auth/me`, {
      withCredentials: true,
    });
  }

  createCall(): Observable<JoinResponse> {
    return this.http.post<JoinResponse>(
      `${this.baseUrl}/rooms/call`,
      {},
      { withCredentials: true },
    );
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
      {},
      { withCredentials: true },
    );
  }

  endRoom(code: string): Observable<OkResponse> {
    return this.http.post<OkResponse>(
      `${this.baseUrl}/rooms/${encodeURIComponent(code)}/end`,
      {},
      { withCredentials: true },
    );
  }
}
