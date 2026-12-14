import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, Directive, ElementRef, PLATFORM_ID, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { io, Socket } from 'socket.io-client';
import { firstValueFrom } from 'rxjs';
import { env } from '../core/env';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { RoomInfo } from '../core/models';
import { GoogleSignInDirective } from '../layout/google-signin.directive';

interface Tile { id: string; name: string; local: boolean; stream?: MediaStream; muted: boolean; }
interface PeerInfo { socketId: string; identity: string; name: string; canPublish: boolean; }

@Directive({ selector: 'video[appStream]', standalone: true })
export class StreamDirective {
  readonly stream = input<MediaStream | undefined>(undefined, { alias: 'appStream' });
  private readonly el = inject<ElementRef<HTMLVideoElement>>(ElementRef);
  ngDoCheck(): void { if (this.el.nativeElement.srcObject !== this.stream()) this.el.nativeElement.srcObject = this.stream() ?? null; }
}

@Component({
  selector: 'app-room', imports: [RouterLink, GoogleSignInDirective, StreamDirective], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="studio">
      @if(loading()){<small class="center" role="status">Connecting…</small>}
      @else if(requiresAuth()){
        <div class="dialog center"><small>Private room</small><h2>Sign in to join</h2>
          <div appGoogleSignIn [width]="240"></div>
          <a class="textlink" routerLink="/app">Back to dashboard</a>
        </div>
      }
      @else if(error()){
        <div class="dialog center"><small>Connection error</small><h2>Unable to join</h2>
          <p>{{error()}}</p><a class="pill blue" routerLink="/app">Back to dashboard ↗</a>
        </div>
      }
      @else if(roomInfo()){
        <header class="between">
          <small><i class="dot"></i>{{roomInfo()?.type === 'broadcast' ? 'Broadcast' : 'Private call'}}</small>
          <h1>{{roomTitle()}}</h1>
          <button class="code" (click)="copyCode()">{{copied() ? 'Copied!' : roomInfo()?.code + ' ⧉'}}</button>
        </header>
        @if(mediaError()){<p class="warn" role="alert">{{mediaError()}}</p>}
        <section class="feeds" [class.multi]="tiles().length > 1">
          @for(tile of tiles(); track tile.id){
            <article>
              <video [appStream]="tile.stream" autoplay playsinline [muted]="tile.local" [class.mirror]="tile.local"></video>
              @if(tile.local && !camEnabled()){<div class="avatar">{{auth.user()?.name?.slice(0,1) || 'Y'}}</div>}
              <span>{{tile.name}}{{tile.muted ? ' · Muted' : ''}}</span>
            </article>
          } @empty {<div class="center"><small>Waiting for video…</small></div>}
        </section>
        <footer>
          @if(canPublish()){
            <button class="pill" [class.off]="!micEnabled()" (click)="toggleMic()">
              <svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>
              {{micEnabled() ? 'Mute' : 'Unmute'}}
            </button>
            <button class="pill" [class.off]="!camEnabled()" (click)="toggleCam()">
              <svg viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="M16 10l6-4v12l-6-4"/></svg>
              {{camEnabled() ? 'Camera off' : 'Camera on'}}
            </button>
          }
          <button class="pill leave" (click)="leaveRoom()">Leave ↗</button>
        </footer>
      }
    </main>
  `,
})
export class RoomComponent {
  private readonly route = inject(ActivatedRoute); private readonly router = inject(Router); private readonly api = inject(ApiService); private readonly platformId = inject(PLATFORM_ID); private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService); readonly loading = signal(true); readonly error = signal<string | null>(null); readonly mediaError = signal<string | null>(null); readonly requiresAuth = signal(false); readonly roomInfo = signal<RoomInfo | null>(null); readonly tiles = signal<Tile[]>([]); readonly micEnabled = signal(false); readonly camEnabled = signal(false); readonly copied = signal(false);
  private socket: Socket | null = null; private localStream: MediaStream | null = null; private peers = new Map<string, RTCPeerConnection>(); private remote = new Map<string, { name: string; stream: MediaStream }>(); private pendingCandidates = new Map<string, RTCIceCandidateInit[]>(); private code = ''; private iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  readonly canPublish = computed(() => { const r = this.roomInfo(); return r?.type === 'call' || r?.hostId === this.auth.user()?.id; });
  readonly roomTitle = computed(() => { const room = this.roomInfo(); return room?.title || room?.code || ''; });
  constructor() { this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => { this.code = (params.get('code') ?? '').toLowerCase(); if (this.code) void this.join(); }); this.destroyRef.onDestroy(() => this.cleanup()); }
  async toggleMic(): Promise<void> { const track = this.localStream?.getAudioTracks()[0]; if (!track) return; track.enabled = !track.enabled; this.micEnabled.set(track.enabled); this.sync(); }
  async toggleCam(): Promise<void> { const track = this.localStream?.getVideoTracks()[0]; if (!track) return; track.enabled = !track.enabled; this.camEnabled.set(track.enabled); this.sync(); }
  async copyCode(): Promise<void> { try { await navigator.clipboard.writeText(this.code); this.copied.set(true); setTimeout(() => this.copied.set(false), 1500); } catch {} }
  leaveRoom(): void { this.cleanup(); void this.router.navigate(['/app']); }
  private async join(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.cleanup(); this.loading.set(true); this.error.set(null); this.mediaError.set(null); await this.auth.loadSession();
    try {
      const res = await firstValueFrom(this.api.joinRoom(this.code)); this.roomInfo.set(res.room); this.iceServers = res.iceServers;
      if (res.room.type === 'call' || res.room.hostId === this.auth.user()?.id) await this.openMedia();
      const endpoint = env.apiUrl.replace(/\/api$/, '') || window.location.origin;
      this.socket = io(endpoint, { path: '/signal', transports: ['websocket'], auth: { token: res.signalingToken } });
      this.socket.on('peers', (peers: PeerInfo[]) => { if (this.canPublish()) peers.forEach(peer => void this.call(peer, res.iceServers)); });
      this.socket.on('peer-joined', (peer: PeerInfo) => { if (this.canPublish()) void this.call(peer, res.iceServers); });
      this.socket.on('peer-left', ({ socketId }: { socketId: string }) => this.dropPeer(socketId));
      this.socket.on('signal', ({ from, data }: { from: string; data: RTCSessionDescriptionInit | RTCIceCandidateInit }) => void this.receive(from, data));
      this.socket.on('connect_error', () => this.mediaError.set('Secure signaling connection failed. Please refresh.'));
      this.sync(); this.loading.set(false);
    } catch (e) { this.loading.set(false); if (e instanceof HttpErrorResponse && e.status === 401) this.requiresAuth.set(true); else this.error.set('Could not connect to this room.'); }
  }
  private async openMedia(): Promise<void> { try { this.localStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 }, facingMode: 'user' }, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); this.micEnabled.set(true); this.camEnabled.set(true); } catch { this.mediaError.set('Camera or microphone permission was denied. You can still watch the room.'); } }
  private async call(peer: PeerInfo, iceServers: RTCIceServer[]): Promise<void> { if (this.peers.has(peer.socketId)) return; const pc = this.createPeer(peer.socketId, peer.name, iceServers); const offer = await pc.createOffer(); await pc.setLocalDescription(offer); this.emit(peer.socketId, pc.localDescription!); }
  private createPeer(id: string, name: string, iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]): RTCPeerConnection { const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' }); this.peers.set(id, pc); this.localStream?.getTracks().forEach(track => pc.addTrack(track, this.localStream!)); pc.onicecandidate = e => { if (e.candidate) this.emit(id, e.candidate.toJSON()); }; pc.ontrack = e => { const stream = e.streams[0] ?? new MediaStream([e.track]); this.remote.set(id, { name, stream }); this.sync(); }; pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.mediaError.set('Media connection failed. Configure a TURN server in ICE_SERVERS_JSON, then rejoin.'); if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) this.dropPeer(id); }; return pc; }
  private async receive(from: string, data: RTCSessionDescriptionInit | RTCIceCandidateInit): Promise<void> { let pc = this.peers.get(from); if ('candidate' in data) { const candidate = data as RTCIceCandidateInit; if (!pc || !pc.remoteDescription) { const queued = this.pendingCandidates.get(from) ?? []; queued.push(candidate); this.pendingCandidates.set(from, queued); return; } try { await pc.addIceCandidate(candidate); } catch { this.mediaError.set('Could not exchange media network details. Please rejoin the room.'); } return; } if (!pc) pc = this.createPeer(from, 'Participant', this.iceServers); const description = data as RTCSessionDescriptionInit; await pc.setRemoteDescription(description); for (const candidate of this.pendingCandidates.get(from) ?? []) { try { await pc.addIceCandidate(candidate); } catch {} } this.pendingCandidates.delete(from); if (description.type === 'offer') { const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); this.emit(from, pc.localDescription!); } }
  private emit(to: string, data: unknown): void { this.socket?.emit('signal', { to, data }); }
  private dropPeer(id: string): void { this.peers.get(id)?.close(); this.peers.delete(id); this.remote.delete(id); this.pendingCandidates.delete(id); this.sync(); }
  private sync(): void { const local: Tile[] = this.localStream ? [{ id: 'local', name: 'You', local: true, stream: this.localStream, muted: !this.micEnabled() }] : []; const remote = Array.from(this.remote, ([id, x]) => ({ id, name: x.name, local: false, stream: x.stream, muted: false })); this.tiles.set([...local, ...remote]); }
  private cleanup(): void { this.socket?.disconnect(); this.socket = null; this.peers.forEach(p => p.close()); this.peers.clear(); this.remote.clear(); this.pendingCandidates.clear(); this.localStream?.getTracks().forEach(t => t.stop()); this.localStream = null; }
}
