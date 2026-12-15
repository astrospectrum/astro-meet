import { ScreenMixer } from '../core/screen-mixer';
import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, Directive, ElementRef, NgZone, PLATFORM_ID, computed, effect, inject, input, signal } from '@angular/core';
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
interface PeerInfo { socketId: string; name: string; canPublish: boolean; }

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
        <div class="dialog center"><small>Room status</small><h2>Session closed</h2>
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
              <video #player (play)="playing(player)" (loadedmetadata)="play(player, tile.local)" [appStream]="tile.stream" autoplay playsinline [muted]="tile.local" [class.mirror]="tile.local && !sharing()"></video>
              @if(tile.local && !sharing() && !camEnabled()){<div class="avatar">{{auth.user()?.name?.slice(0,1) || 'Y'}}</div>}
              @if(tile.local && sharing() && camEnabled() && mixer){
                <div class="share-preview">
                  <div class="share-frame" [style.--ratio]="mixer.ratio()">
                    @let box = mixer.box();
                    <div class="facecam" [style.left.%]="100*box.left" [style.top.%]="100*box.top"
                      [style.width.%]="100*box.w" [style.height.%]="100*box.h"
                      (pointermove)="mixer.move($event)" (lostpointercapture)="mixer.end()">
                      <button class="move-cam" aria-label="Move camera with arrow keys or drag"
                        title="Drag to move camera" (pointerdown)="mixer.begin($event,false)"
                        (keydown)="mixer.key($event,false)"></button>
                      <button class="size-cam" aria-label="Resize camera with arrow keys or drag"
                        title="Drag to resize camera" (pointerdown)="mixer.begin($event,true)"
                        (keydown)="mixer.key($event,true)">⤡</button>
                    </div>
                  </div>
                </div>
              }
              <span>{{tile.name}}{{tile.muted ? ' · Muted' : ''}}</span>
            </article>
          } @empty {<div class="center"><small>Waiting for video…</small></div>}
        </section>
        @if(sharing() && camEnabled()){
          <small class="camera-tip">Drag your camera to move it · Drag its top-left corner to resize</small>
        }
        @if(isHost()){
          <details class="roster">
            <summary>{{roomInfo()?.type === 'call' ? 'Participants' : 'Viewers'}} · {{participants().length}}</summary>
            @for(person of participants(); track person.id){
              <div>
                <span>{{person.name}} · {{person.id.slice(-4)}}</span>
                @if(roomInfo()?.type === 'call'){
                  <button class="code" [disabled]="person.muted" (click)="control('mute', person.id)">{{person.muted ? 'Muted' : 'Mute mic'}}</button>
                } @else {
                  <button class="code" (click)="control('audio', person.id, !person.muted)">{{person.muted ? 'Restore audio' : 'Pause audio'}}</button>
                }
                <button class="code" (click)="control('remove', person.id)">Remove</button>
              </div>
            } @empty {<p>Waiting for people to join.</p>}
          </details>
        }
        @if(audioPaused()){<small>Audio paused by the host</small>}
        <footer>
          <small role="status">{{mediaStatus()}}</small>
          @if(canPublish()){<button class="pill" [disabled]="switching() || !localStream" (click)="toggleShare()">{{sharing() ? 'Stop sharing' : 'Share screen'}}</button>}
          @if(audioBlocked()){
            <button class="pill" (click)="enableAudio()">Play with sound</button>
          }
          @if(canPublish()){
            <button class="pill" [disabled]="!localStream" [class.off]="!micEnabled()" (click)="toggleMic()">
              <svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>
              {{micEnabled() ? 'Mute' : 'Unmute'}}
            </button>
            <button class="pill" [disabled]="!localStream" [class.off]="!camEnabled()" (click)="toggleCam()">
              <svg viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="M16 10l6-4v12l-6-4"/></svg>
              {{camEnabled() ? 'Camera off' : 'Camera on'}}
            </button>
          }
          @if(isHost()){
            <button class="pill leave" [disabled]="ending()" (click)="endRoom()">{{ending() ? 'Ending…' : roomInfo()?.type === 'call' ? 'End for everyone' : 'End broadcast'}}</button>
          }
          @if(!isHost() || roomInfo()?.type === 'call'){
            <button class="pill leave" (click)="leaveRoom()">Leave ↗</button>
          }
        </footer>
      }
    </main>
  `,
})
export class RoomComponent {
  private readonly route = inject(ActivatedRoute); private readonly router = inject(Router); private readonly api = inject(ApiService); private readonly platformId = inject(PLATFORM_ID); private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService); readonly loading = signal(true); readonly error = signal<string | null>(null); readonly mediaError = signal<string | null>(null); readonly requiresAuth = signal(false); readonly roomInfo = signal<RoomInfo | null>(null); readonly tiles = signal<Tile[]>([]); readonly micEnabled = signal(false); readonly camEnabled = signal(false); readonly copied = signal(false); readonly sharing = signal(false); readonly mediaStatus = signal('Connecting…'); readonly participants = signal<Array<{id:string;name:string;muted:boolean}>>([]);
  private socket: Socket | null = null; protected localStream: MediaStream | null = null; private peers = new Map<string, RTCPeerConnection>(); private remote = new Map<string, { name: string; stream: MediaStream }>(); private pendingCandidates = new Map<string, RTCIceCandidateInit[]>(); private code = ''; private iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  readonly canPublish = computed(() => { const r = this.roomInfo(); return r?.type === 'call' || this.isHost(); });
  readonly roomTitle = computed(() => { const room = this.roomInfo(); return room?.title || room?.code || ''; });
  constructor() {
    effect(() => {
      if (this.requiresAuth() && this.auth.user()) void this.join();
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => { this.code = (params.get('code') ?? '').toLowerCase(); if (this.code) void this.join(); }); this.destroyRef.onDestroy(() => this.cleanup()); }
  async toggleMic(): Promise<void> { const track = this.localStream?.getAudioTracks()[0]; if (!track) return; track.enabled = !track.enabled; this.micEnabled.set(track.enabled); this.socket?.emit("mic", !track.enabled); this.sync(); }
  async toggleCam(): Promise<void> { const track = this.localStream?.getVideoTracks()[0]; if (!track) return; track.enabled = !track.enabled; this.camEnabled.set(track.enabled); this.sync(); }
  async copyCode(): Promise<void> { try { await navigator.clipboard.writeText(this.code); this.copied.set(true); setTimeout(() => this.copied.set(false), 1500); } catch {} }
  leaveRoom(): void { this.cleanup(); void this.router.navigate(['/app']); }
  private stopBroadcast?: ReturnType<typeof import('../core/broadcast').broadcast>;
  readonly audioPaused = signal(false);
  readonly ending = signal(false);
  readonly switching = signal(false);
  private audioSenders = new Map<string, RTCRtpSender>();
  private refresh?: ReturnType<typeof setInterval>;
  private generation = 0;
  private blocked = new Set<HTMLVideoElement>();
  private screen?: MediaStream;
  private readonly zone = inject(NgZone);
  protected mixer?: ScreenMixer;
  readonly audioBlocked = signal(false);
  readonly isHost = signal(false);

  async toggleShare() {
    if (this.switching() || !this.localStream) return;
    if (this.screen) return this.restoreCamera();
    const version = this.generation;
    this.switching.set(true);
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({video:true, audio:false});
      const track = display.getVideoTracks()[0];
      if (version !== this.generation) { track.stop(); return; }
      const mixer = this.mixer = new ScreenMixer(track, this.localStream.getVideoTracks()[0]);
      track.onended = () => { if (this.mixer === mixer) void this.restoreCamera(); };
      const mixed = await this.zone.runOutsideAngular(() => mixer.start());
      if (this.mixer !== mixer) return;
      this.screen = mixed;
      await this.replaceVideo(mixed.getVideoTracks()[0]);
      if (this.mixer === mixer) {
        this.sharing.set(true);
        this.sync();
      }
    } catch (error) {
      if (version !== this.generation) return;
      if (!this.mixer && error instanceof DOMException && error.name === 'AbortError') return;
      if (this.mixer) await this.restoreCamera();
      if (!(error instanceof DOMException && error.name === 'NotAllowedError'))
        this.mediaError.set('Could not start screen sharing.');
    } finally {
      if (version === this.generation) this.switching.set(false);
    }
  }

  private async replaceVideo(track: MediaStreamTrack) {
    const changes = [...this.peers.values()].flatMap(pc => pc.getSenders()
      .filter(sender => sender.track?.kind === 'video').map(sender => sender.replaceTrack(track)));
    if (this.stopBroadcast) changes.push(this.stopBroadcast.replaceVideo(track));
    await Promise.all(changes);
  }

  private async restoreCamera() {
    this.mixer?.stop();
    this.mixer = undefined;
    this.screen = undefined;
    this.sharing.set(false);
    this.sync();
    const camera = this.localStream?.getVideoTracks()[0];
    if (!camera) return;
    this.switching.set(true);
    try { await this.replaceVideo(camera); }
    catch { this.mediaError.set('Camera could not resume. Rejoin to reconnect.'); }
    finally { this.switching.set(false); }
  }

  control(action: string, target: string, muted?: boolean) {
    if (!this.socket?.connected) return;
    this.socket.emit('host-control', {action, target, muted});
  }

  async endRoom() {
    if (this.ending() || !this.isHost() || !window.confirm('End this session for everyone?')) return;
    const version = this.generation;
    this.ending.set(true);
    try {
      await firstValueFrom(this.api.endRoom(this.code));
      if (version !== this.generation) return;
      if (this.socket?.connected) {
        await this.socket.timeout(2500).emitWithAck('host-control', {action:'end'}).catch(() => {});
      }
      if (version !== this.generation) return;
      this.leaveRoom();
    } catch {
      this.mediaError.set('Could not end the session. Please try again.');
    } finally { this.ending.set(false); }
  }

  private bindRoom(socket: Socket) {
    this.socket = socket;
    const terminate = (reason: string) => {
      this.cleanup();
      this.loading.set(false);
      this.error.set(reason);
    };
    socket.on('sfu-error', terminate);
    this.refresh = setInterval(async () => {
      try {
        const fresh = await firstValueFrom(this.api.joinRoom(this.code));
        if (this.socket !== socket) return;
        if (fresh.host !== this.isHost())
          return terminate('Session changed. Please rejoin.');
        socket.auth = { token: fresh.signalingToken };
        this.iceServers.splice(0, this.iceServers.length, ...fresh.iceServers);
        await this.stopBroadcast?.refreshIce(this.iceServers);
        for (const pc of this.peers.values())
          pc.setConfiguration({...pc.getConfiguration(), iceServers: this.iceServers});
      } catch (error) {
        if (this.socket !== socket) return;
        if (error instanceof HttpErrorResponse && [401,404].includes(error.status))
          terminate('Session ended. Please rejoin.');
        else this.mediaError.set('Connection credentials could not refresh. Rejoin if media stops.');
      }
    }, 45 * 60 * 1000);
    socket.on('participant-list', list => {
      this.participants.set(list);
      if (!this.stopBroadcast && this.roomInfo()?.type === 'broadcast') {
        for (const person of this.participants()) {
          const sender = this.audioSenders.get(person.id);
          const track = person.muted ? null : this.localStream?.getAudioTracks()[0];
          if (sender && track !== undefined && sender.track !== track)
            void sender.replaceTrack(track).catch(() => this.mediaError.set('Audio control failed.'));
        }
      }
    });
    socket.on('mute-mic', () => {
      const track = this.localStream?.getAudioTracks()[0];
      if (track) track.enabled = false;
      this.micEnabled.set(false);
      this.sync();
    });
    socket.on('viewer-audio', muted => this.audioPaused.set(muted));
    socket.on('control-error', () => this.mediaError.set('Audio control failed.'));
    socket.on('room-full', ({limit}) => terminate('This call is full. Limit of ' + limit + ' people.'));
    socket.on('rejected', terminate);
    socket.on('removed', () => terminate('The host removed you from this session.'));
    socket.on('ended', () => {
      if (this.ending()) this.leaveRoom();
      else terminate('The host ended this session.');
    });
    socket.on('connect_error', err => {
      if (!socket.active) terminate(err.message);
      else this.mediaStatus.set('Retrying connection…');
    });
    socket.on('connect', () => {
      this.mediaStatus.set('Waiting for others');
      this.audioPaused.set(false);
      if (this.roomInfo()?.type === 'call') socket.emit('mic', !this.micEnabled());
    });
    socket.on('disconnect', reason => {
      if (reason === 'io server disconnect') return terminate('Disconnected by the server. Please rejoin.');
      this.mediaStatus.set('Reconnecting…');
      this.participants.set([]);
      for (const id of this.peers.keys()) this.dropPeer(id);
    });
  }

  play(player: HTMLVideoElement, local: boolean) {
    if (local) return;
    const version = this.generation;
    void player.play().catch(() => {
      if (version === this.generation && player.isConnected && player.paused) {
        this.blocked.add(player);
        this.audioBlocked.set(true);
      }
    });
  }
  playing(player: HTMLVideoElement) {
    this.blocked.delete(player);
    this.audioBlocked.set(this.blocked.size > 0);
  }
  enableAudio() {
    for (const player of this.blocked) {
      if (player.isConnected) this.play(player, false);
      else this.playing(player);
    }
  }

  private async join(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.cleanup(); const version = this.generation; this.requiresAuth.set(false); this.loading.set(true); this.error.set(null); this.mediaError.set(null);
    try {
      await this.auth.loadSession();
      if (version !== this.generation) return;
      const res = await firstValueFrom(this.api.joinRoom(this.code)); if (version !== this.generation) return; this.roomInfo.set(res.room); this.isHost.set(res.host); this.iceServers = res.iceServers;
      if (res.room.type === 'call' || res.host) await this.openMedia(version);
      if (version !== this.generation) return;
      const endpoint = res.signalingUrl || env.apiUrl.replace(/\/api$/, '') || window.location.origin;
      if (res.room.type === 'broadcast' && res.host && !this.localStream) {
        this.mediaStatus.set('Camera and microphone unavailable');
        this.mediaError.set('Allow camera and microphone access, then refresh to start broadcasting.');
        this.loading.set(false);
        return;
      }
      if (res.sfu && res.room.type === 'broadcast') {
        const { broadcast } = await import('../core/broadcast');
        if (version !== this.generation) return;
        const socket = io(endpoint, { path: '/signal', transports: ['websocket'],
          autoConnect: false, auth: { token: res.signalingToken } });
        this.bindRoom(socket);
        this.stopBroadcast = broadcast(socket, this.localStream, stream => {
          if (stream) this.remote.set('host', { name: res.room.hostName, stream });
          else this.remote.clear();
          this.sync();
        }, message => this.mediaError.set(message), label => this.mediaStatus.set(label), res.iceServers);
        this.sync();
        this.loading.set(false);
        return;
      }
      const socket = io(endpoint, { path: '/signal', transports: ['websocket'],
        autoConnect: false, auth: { token: res.signalingToken } });
      this.bindRoom(socket);
      const failed = () => {
        if (socket === this.socket) this.mediaError.set('Could not negotiate media. Please rejoin.');
      };
      // The newcomer offers in calls. Only the publisher offers in broadcasts.
      socket.on('peers', (peers: PeerInfo[]) => {
        if (this.canPublish()) peers.forEach(peer => void this.call(peer, this.iceServers).catch(failed));
      });
      socket.on('peer-joined', (peer: PeerInfo) => {
        if (res.room.type === 'broadcast' && this.isHost()) void this.call(peer, this.iceServers).catch(failed);
      });
      socket.on('peer-left', ({socketId}) => this.dropPeer(socketId));
      socket.on('signal', ({from, name, data}) => void this.receive(from, name, data).catch(failed));
      socket.connect();
      this.sync(); this.loading.set(false);
    } catch (e) { if (version !== this.generation) return; this.cleanup(); this.loading.set(false); if (e instanceof HttpErrorResponse && e.status === 401) this.requiresAuth.set(true); else this.error.set('Could not connect to this room.'); }
  }
  private async openMedia(version: number): Promise<void> { try { const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 }, facingMode: 'user' }, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (version !== this.generation) { stream.getTracks().forEach(t => t.stop()); return; } this.localStream = stream; this.micEnabled.set(true); this.camEnabled.set(true); } catch { this.mediaError.set('Camera or microphone permission was denied. You can still watch the room.'); } }
  private async call(peer: PeerInfo, iceServers: RTCIceServer[]): Promise<void> { if (this.peers.has(peer.socketId)) return; const pc = this.createPeer(peer.socketId, peer.name, iceServers); const offer = await pc.createOffer(); await pc.setLocalDescription(offer); this.emit(peer.socketId, pc.localDescription!); }
  private createPeer(id: string, name: string, iceServers: RTCIceServer[]) {
    const pc = new RTCPeerConnection({iceServers, bundlePolicy:'max-bundle', rtcpMuxPolicy:'require'});
    this.peers.set(id, pc);
    const publishing = this.roomInfo()?.type === 'broadcast' && this.isHost();
    const stream = this.localStream;
    if (stream) {
      for (const original of stream.getTracks()) {
        const track = original.kind === 'video' ? this.screen?.getVideoTracks()[0] ?? original : original;
        const sender = publishing
          ? pc.addTransceiver(track, {direction:'sendonly', streams:[stream]}).sender
          : pc.addTrack(track, stream);
        if (track.kind === 'audio') this.audioSenders.set(id, sender);
      }
    } else if (this.roomInfo()?.type === 'call') {
      for (const kind of ['audio','video']) pc.addTransceiver(kind, {direction:'recvonly'});
    }
    pc.onicecandidate = e => {
      if (e.candidate && this.peers.get(id) === pc) this.emit(id, e.candidate.toJSON());
    };
    pc.ontrack = e => {
      if (publishing || this.peers.get(id) !== pc) return;
      const media = e.streams[0] ?? this.remote.get(id)?.stream ?? new MediaStream();
      if (!e.streams.length) media.addTrack(e.track);
      this.remote.set(id, {name, stream: media});
      this.sync();
    };
    pc.onconnectionstatechange = () => this.updateStatus();
    this.updateStatus();
    return pc;
  }

  private updateStatus() {
    if (!this.socket?.connected) return;
    const states = [...this.peers.values()].map(pc => pc.connectionState);
    this.mediaStatus.set(!states.length ? 'Waiting for others'
      : states.includes('failed') ? 'Media failed · Rejoin to retry'
      : states.includes('disconnected') ? 'Media interrupted'
      : states.every(state => state === 'connected') ? 'Media connected'
      : 'Connecting media…');
  }
  private async receive(from: string, name: string, data: RTCSessionDescriptionInit | RTCIceCandidateInit): Promise<void> { let pc = this.peers.get(from); if ('candidate' in data) { const candidate = data as RTCIceCandidateInit; if (!pc || !pc.remoteDescription) { const queued = this.pendingCandidates.get(from) ?? []; queued.push(candidate); this.pendingCandidates.set(from, queued); return; } try { await pc.addIceCandidate(candidate); } catch { this.mediaError.set('Could not exchange media network details. Please rejoin the room.'); } return; } if (!pc) pc = this.createPeer(from, name, this.iceServers); const description = data as RTCSessionDescriptionInit; await pc.setRemoteDescription(description); for (const candidate of this.pendingCandidates.get(from) ?? []) { try { await pc.addIceCandidate(candidate); } catch {} } this.pendingCandidates.delete(from); if (description.type === 'offer') { const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); this.emit(from, pc.localDescription!); } }
  private emit(to: string, data: unknown): void { this.socket?.emit('signal', { to, data }); }
  private dropPeer(id: string): void { this.peers.get(id)?.close(); this.peers.delete(id); this.audioSenders.delete(id); this.updateStatus(); this.remote.delete(id); this.pendingCandidates.delete(id); this.sync(); }
  private sync(): void { const local: Tile[] = this.localStream ? [{ id: 'local', name: 'You', local: true, stream: this.screen ?? this.localStream, muted: !this.micEnabled() }] : []; const remote = Array.from(this.remote, ([id, x]) => ({ id, name: x.name, local: false, stream: x.stream, muted: false })); this.tiles.set([...local, ...remote]); }
  private cleanup(): void {
    this.generation++;
    clearInterval(this.refresh);
    this.socket?.removeAllListeners();
    this.stopBroadcast?.();
    this.stopBroadcast = undefined;
    this.socket?.disconnect();
    this.socket = null;
    this.peers.forEach(p => p.close());
    this.peers.clear();
    this.audioSenders.clear();
    this.remote.clear();
    this.pendingCandidates.clear();
    this.mixer?.stop();
    this.mixer = undefined;
    this.screen = undefined;
    this.localStream?.getTracks().forEach(t => t.stop());
    this.localStream = null;
    this.blocked.clear();
    this.audioBlocked.set(false);
    this.audioPaused.set(false);
    this.sharing.set(false);
    this.switching.set(false);
    this.participants.set([]);
    this.tiles.set([]);
    this.micEnabled.set(false);
    this.camEnabled.set(false);
    this.mediaStatus.set('Connecting…');
  }
}
