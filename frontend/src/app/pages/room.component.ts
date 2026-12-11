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
  <main class="flex-1 min-h-[calc(100vh-3.5rem)] p-4 md:p-6 flex flex-col">
    @if (loading()) { <div class="flex-1 grid place-items-center text-sm font-mono text-[#5B616E]">Connecting securely…</div> }
    @else if (requiresAuth()) { <div class="flex-1 grid place-items-center"><section class="w-full max-w-sm bg-white border border-[#E2DFD7] rounded-2xl p-7"><p class="text-xs font-mono uppercase tracking-wider text-[#5B616E]">Private room</p><h1 class="mt-2 text-xl font-semibold">Sign in to join this call</h1><div class="mt-6" appGoogleSignIn [width]="240"></div></section></div> }
    @else if (error()) { <div class="flex-1 grid place-items-center"><section class="max-w-md bg-white border border-red-300 rounded-2xl p-7"><h1 class="text-xl font-semibold">Unable to join room</h1><p class="mt-2 text-sm text-red-700">{{ error() }}</p><a routerLink="/app" class="inline-block mt-5 text-sm underline">Back to home</a></section></div> }
    @else if (roomInfo()) {
      <header class="bg-white border border-[#E2DFD7] rounded-2xl px-5 py-3.5 flex items-center justify-between gap-3"><div><span class="text-[10px] font-mono uppercase tracking-[.18em] text-emerald-700">Direct WebRTC</span><h1 class="text-sm font-semibold">{{ roomTitle() }}</h1></div><span class="text-xs font-mono text-[#5B616E]">{{ tiles().length }} connected</span></header>
      @if (mediaError()) { <p class="mt-3 p-3 rounded-xl bg-amber-50 text-amber-800 text-sm">{{ mediaError() }}</p> }
      <section class="flex-1 mt-4 grid gap-4" [class]="tiles().length <= 1 ? 'grid-cols-1 max-w-4xl mx-auto w-full' : 'grid-cols-1 md:grid-cols-2'">
        @for (tile of tiles(); track tile.id) { <article class="relative bg-[#0B0D11] rounded-2xl overflow-hidden aspect-video grid place-items-center"><video [appStream]="tile.stream" autoplay playsinline [muted]="tile.local" class="w-full h-full object-cover" [class.-scale-x-100]="tile.local"></video>@if (!tile.stream) {<div class="w-16 h-16 rounded-full bg-slate-800 grid place-items-center text-white text-xl">{{ tile.name.slice(0,1).toUpperCase() }}</div>}<span class="absolute bottom-3 left-3 bg-white rounded-full px-3 py-1 text-xs">{{ tile.local ? tile.name + ' (You)' : tile.name }}{{ tile.muted ? ' · muted' : '' }}</span></article> }
      </section>
      <footer class="mt-4 flex justify-center"><div class="bg-white border border-[#E2DFD7] rounded-full p-2 flex gap-2"><button (click)="toggleMic()" class="px-4 py-2 rounded-full text-xs font-mono bg-[#F6F5F1]">{{ micEnabled() ? 'Mute' : 'Unmute' }}</button><button (click)="toggleCam()" class="px-4 py-2 rounded-full text-xs font-mono bg-[#F6F5F1]">{{ camEnabled() ? 'Camera off' : 'Camera on' }}</button><button (click)="copyCode()" class="px-4 py-2 rounded-full text-xs font-mono bg-[#F6F5F1]">{{ copied() ? 'Copied' : 'Copy code' }}</button><button (click)="leaveRoom()" class="px-5 py-2 rounded-full text-xs font-mono bg-[#0A0C10] text-white">Leave</button></div></footer>
    }
  </main>`
})
export class RoomComponent {
  private readonly route = inject(ActivatedRoute); private readonly router = inject(Router); private readonly api = inject(ApiService); private readonly platformId = inject(PLATFORM_ID); private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService); readonly loading = signal(true); readonly error = signal<string | null>(null); readonly mediaError = signal<string | null>(null); readonly requiresAuth = signal(false); readonly roomInfo = signal<RoomInfo | null>(null); readonly tiles = signal<Tile[]>([]); readonly micEnabled = signal(false); readonly camEnabled = signal(false); readonly copied = signal(false);
  private socket: Socket | null = null; private localStream: MediaStream | null = null; private peers = new Map<string, RTCPeerConnection>(); private remote = new Map<string, { name: string; stream: MediaStream }>(); private code = ''; private iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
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
  private createPeer(id: string, name: string, iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]): RTCPeerConnection { const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' }); this.peers.set(id, pc); this.localStream?.getTracks().forEach(track => pc.addTrack(track, this.localStream!)); pc.onicecandidate = e => { if (e.candidate) this.emit(id, e.candidate.toJSON()); }; pc.ontrack = e => { const stream = e.streams[0] ?? new MediaStream([e.track]); this.remote.set(id, { name, stream }); this.sync(); }; pc.onconnectionstatechange = () => { if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) this.dropPeer(id); }; return pc; }
  private async receive(from: string, data: RTCSessionDescriptionInit | RTCIceCandidateInit): Promise<void> { let pc = this.peers.get(from); if ('candidate' in data) { if (pc) await pc.addIceCandidate(data); return; } if (!pc) pc = this.createPeer(from, 'Participant', this.iceServers); const description = data as RTCSessionDescriptionInit; await pc.setRemoteDescription(description); if (description.type === 'offer') { const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); this.emit(from, pc.localDescription!); } }
  private emit(to: string, data: unknown): void { this.socket?.emit('signal', { to, data }); }
  private dropPeer(id: string): void { this.peers.get(id)?.close(); this.peers.delete(id); this.remote.delete(id); this.sync(); }
  private sync(): void { const local: Tile[] = this.localStream ? [{ id: 'local', name: 'You', local: true, stream: this.localStream, muted: !this.micEnabled() }] : []; const remote = Array.from(this.remote, ([id, x]) => ({ id, name: x.name, local: false, stream: x.stream, muted: false })); this.tiles.set([...local, ...remote]); }
  private cleanup(): void { this.socket?.disconnect(); this.socket = null; this.peers.forEach(p => p.close()); this.peers.clear(); this.remote.clear(); this.localStream?.getTracks().forEach(t => t.stop()); this.localStream = null; }
}
