import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Participant, Room, RoomEvent, Track, VideoPresets } from 'livekit-client';
import { firstValueFrom } from 'rxjs';
import { env } from '../core/env';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { RoomInfo } from '../core/models';
import { GoogleSignInDirective } from '../layout/google-signin.directive';

interface ParticipantTile {
  identity: string;
  name: string;
  isLocal: boolean;
  videoTrack?: Track;
  isAudioMuted: boolean;
}

interface CameraOption {
  deviceId: string;
  shortLabel: string;
  rawLabel: string;
}

@Directive({
  selector: 'video[appVideoTrack]',
  standalone: true,
})
export class VideoTrackDirective {
  readonly track = input<Track | undefined>(undefined, {
    alias: 'appVideoTrack',
  });
  private readonly el = inject<ElementRef<HTMLVideoElement>>(ElementRef);

  constructor() {
    effect((onCleanup) => {
      const currentTrack = this.track();
      const videoEl = this.el.nativeElement;
      if (!currentTrack) {
        return;
      }
      currentTrack.attach(videoEl);
      onCleanup(() => {
        currentTrack.detach(videoEl);
      });
    });
  }
}

@Component({
  selector: 'app-room',
  imports: [RouterLink, GoogleSignInDirective, VideoTrackDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex-1 flex flex-col min-h-[calc(100vh-3.5rem)] md:min-h-screen p-4 md:p-6">
      <div #audioContainer class="hidden"></div>

      @if (loading()) {
        <div class="flex-1 flex items-center justify-center">
          <div class="bg-white border border-[#E2DFD7] rounded-2xl px-7 py-5 text-sm font-mono text-[#5B616E]">
            Connecting to room...
          </div>
        </div>
      } @else if (requiresAuth()) {
        <div class="flex-1 flex items-center justify-center">
          <div class="w-full max-w-sm bg-white border border-[#E2DFD7] rounded-2xl p-7">
            <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
              Private Room
            </div>
            <h1 class="mt-2 text-xl font-semibold tracking-tight text-[#0A0C10]">
              Sign in to join this call
            </h1>
            <p class="mt-1.5 text-sm text-[#5B616E] leading-relaxed">
              Private video calls require a verified Google account.
            </p>
            @if (auth.error()) {
              <div class="mt-4 p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {{ auth.error() }}
              </div>
            }
            <div class="mt-6 flex flex-col items-start gap-4">
              @if (hasGoogleClientId) {
                <div appGoogleSignIn [width]="240"></div>
              } @else {
                <div class="text-xs text-[#5B616E]">
                  Configure GOOGLE_CLIENT_ID in frontend/.env to sign in.
                </div>
              }
              <a
                routerLink="/app"
                class="text-xs font-mono uppercase tracking-wider text-[#5B616E] hover:text-[#0A0C10]"
              >
                Back to Home
              </a>
            </div>
          </div>
        </div>
      } @else if (error()) {
        <div class="flex-1 flex items-center justify-center">
          <div class="w-full max-w-md bg-white border border-red-300 rounded-2xl p-7">
            <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-red-600">
              Connection Error
            </div>
            <h1 class="mt-2 text-xl font-semibold tracking-tight text-[#0A0C10]">
              Unable to join room
            </h1>
            <p class="mt-1.5 text-sm text-red-700">
              {{ error() }}
            </p>
            <div class="mt-6">
              <a
                routerLink="/app"
                class="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800"
              >
                <span>Back to Home</span>
                <span>→</span>
              </a>
            </div>
          </div>
        </div>
      } @else {
        @if (roomInfo(); as info) {
          <header class="bg-white border border-[#E2DFD7] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.18em] bg-[#F6F5F1] border border-[#E2DFD7] rounded-full text-[#0A0C10]">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                <span>{{ info.type === 'broadcast' ? 'Broadcast' : 'Private Call' }}</span>
              </span>
              <h1 class="text-sm font-semibold tracking-tight text-[#0A0C10] truncate">
                {{ info.title || info.code }}
              </h1>
              <span class="px-2.5 py-0.5 text-[11px] font-mono text-[#5B616E] bg-[#F6F5F1] rounded-md">
                {{ info.code }}
              </span>
            </div>

            <div class="flex items-center gap-3">
              @if (info.type === 'call') {
                <span class="text-[11px] font-mono uppercase tracking-wider text-[#5B616E]">
                  {{ tiles().length }} in call
                </span>
              }
              @if (needsAudioUnlock()) {
                <button
                  type="button"
                  (click)="unlockAudio()"
                  class="px-4 py-1.5 text-xs font-mono uppercase tracking-[0.12em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 cursor-pointer"
                >
                  Click to unmute audio
                </button>
              }
            </div>
          </header>

          @if (mediaError()) {
            <div class="mt-3 px-4 py-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl">
              {{ mediaError() }}
            </div>
          }

          <div class="flex-1 mt-4 flex flex-col">
            @if (info.type === 'call') {
              <div [class]="callGridClass()">
                @for (tile of tiles(); track tile.identity) {
                  <div class="relative bg-[#0B0D11] border border-slate-800 rounded-2xl overflow-hidden aspect-video flex items-center justify-center">
                    @if (tile.videoTrack) {
                      <video
                        [appVideoTrack]="tile.videoTrack"
                        autoplay
                        playsinline
                        [muted]="tile.isLocal"
                        [class]="tile.isLocal && !isBackCamera() ? 'w-full h-full object-cover -scale-x-100' : 'w-full h-full object-cover'"
                      ></video>
                    } @else {
                      <div class="w-16 h-16 rounded-full bg-slate-800 border border-slate-700 text-white text-xl font-semibold flex items-center justify-center">
                        {{ tile.name.slice(0, 1).toUpperCase() }}
                      </div>
                    }

                    <div class="absolute bottom-3 left-3 px-3 py-1.5 bg-white border border-[#E2DFD7] rounded-full text-xs font-medium text-[#0A0C10] flex items-center gap-2">
                      <span>{{ tile.isLocal ? tile.name + ' (You)' : tile.name }}</span>
                      @if (tile.isAudioMuted) {
                        <span class="text-[10px] font-mono uppercase text-[#5B616E]">Muted</span>
                      }
                    </div>
                  </div>
                }
              </div>
            } @else {
              <div class="flex-1 bg-[#0B0D11] border border-slate-800 rounded-2xl overflow-hidden flex items-center justify-center min-h-[380px] relative">
                @if (hostTile(); as host) {
                  @if (host.videoTrack) {
                    <video
                      [appVideoTrack]="host.videoTrack"
                      autoplay
                      playsinline
                      [muted]="host.isLocal"
                      [class]="host.isLocal && !isBackCamera() ? 'w-full h-full max-h-[72vh] object-contain -scale-x-100' : 'w-full h-full max-h-[72vh] object-contain'"
                    ></video>
                  } @else {
                    <div class="text-center text-slate-300 px-6">
                      <div class="w-18 h-18 mx-auto rounded-full bg-slate-800 border border-slate-700 text-white text-xl font-semibold flex items-center justify-center">
                        {{ host.name.slice(0, 1).toUpperCase() }}
                      </div>
                      <p class="mt-3 text-sm font-mono text-slate-400">{{ host.name }} · Camera off</p>
                    </div>
                  }
                } @else {
                  <div class="text-sm font-mono text-slate-400">
                    Waiting for host stream...
                  </div>
                }
              </div>
            }
          </div>

          <footer class="mt-4 flex justify-center px-2">
            <div class="w-full sm:w-auto bg-white border border-[#E2DFD7] rounded-2xl sm:rounded-full px-3 py-2.5 sm:py-2 flex flex-wrap items-center justify-center gap-2 shadow-sm">
              @if (canPublish()) {
                <button
                  type="button"
                  (click)="toggleMic()"
                  class="px-4 py-2 text-xs font-mono uppercase tracking-[0.12em] bg-[#F6F5F1] border border-[#E2DFD7] rounded-full text-[#0A0C10] hover:border-[#0A0C10] transition-colors cursor-pointer"
                >
                  {{ micEnabled() ? 'Mute' : 'Unmute' }}
                </button>

                <button
                  type="button"
                  (click)="toggleCam()"
                  class="px-4 py-2 text-xs font-mono uppercase tracking-[0.12em] bg-[#F6F5F1] border border-[#E2DFD7] rounded-full text-[#0A0C10] hover:border-[#0A0C10] transition-colors cursor-pointer"
                >
                  {{ camEnabled() ? 'Camera Off' : 'Camera On' }}
                </button>

                @if (camEnabled() && cameras().length === 2) {
                  <button
                    type="button"
                    (click)="cycleCamera()"
                    [disabled]="switchingCamera()"
                    class="px-4 py-2 text-xs font-mono uppercase tracking-[0.12em] bg-[#F6F5F1] border border-[#E2DFD7] rounded-full text-[#0A0C10] hover:border-[#0A0C10] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {{ switchingCamera() ? 'Switching...' : 'Flip Camera' }}
                  </button>
                } @else if (camEnabled() && cameras().length > 2) {
                  <div class="inline-flex items-center gap-1 bg-[#F6F5F1] border border-[#E2DFD7] rounded-full p-0.5">
                    @for (cam of cameras(); track cam.deviceId) {
                      <button
                        type="button"
                        (click)="selectCamera(cam.deviceId)"
                        [disabled]="switchingCamera()"
                        [title]="cam.rawLabel"
                        [class]="cam.deviceId === activeCameraId()
                          ? 'px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.1em] bg-[#0A0C10] text-[#F6F5F1] rounded-full cursor-pointer'
                          : 'px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.1em] text-[#5B616E] hover:text-[#0A0C10] rounded-full cursor-pointer'"
                      >
                        {{ cam.shortLabel }}
                      </button>
                    }
                  </div>
                }
              }

              @if (info.type === 'call' || isHost()) {
                <button
                  type="button"
                  (click)="copyCode()"
                  class="px-4 py-2 text-xs font-mono uppercase tracking-[0.12em] bg-[#F6F5F1] border border-[#E2DFD7] rounded-full text-[#0A0C10] hover:border-[#0A0C10] transition-colors cursor-pointer"
                >
                  {{ copied() ? 'Copied' : 'Copy Code' }}
                </button>
              }

              @if (info.type === 'broadcast' && isHost()) {
                <button
                  type="button"
                  (click)="endBroadcast()"
                  [disabled]="ending()"
                  class="px-5 py-2 text-xs font-mono uppercase tracking-[0.12em] bg-red-600 text-white rounded-full hover:bg-red-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {{ ending() ? 'Ending...' : 'End Broadcast' }}
                </button>
              } @else {
                <button
                  type="button"
                  (click)="leaveRoom()"
                  class="px-5 py-2 text-xs font-mono uppercase tracking-[0.12em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Leave
                </button>
              }
            </div>
          </footer>
        }
      }
    </div>
  `,
})
export class RoomComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService);
  readonly hasGoogleClientId = env.googleClientId.trim().length > 0;

  private readonly audioContainer =
    viewChild<ElementRef<HTMLElement>>('audioContainer');

  private lkRoom: Room | null = null;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private leaving = false;
  private currentCode = '';
  private joinVersion = 0;

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly mediaError = signal<string | null>(null);
  readonly requiresAuth = signal(false);
  readonly roomInfo = signal<RoomInfo | null>(null);
  readonly tiles = signal<ParticipantTile[]>([]);
  readonly micEnabled = signal(false);
  readonly camEnabled = signal(false);
  readonly cameras = signal<CameraOption[]>([]);
  readonly activeCameraId = signal<string | null>(null);
  readonly switchingCamera = signal(false);
  readonly needsAudioUnlock = signal(false);
  readonly copied = signal(false);
  readonly ending = signal(false);

  readonly isHost = computed(() => {
    const info = this.roomInfo();
    const user = this.auth.user();
    return Boolean(info && user && info.hostId === user.id);
  });

  readonly canPublish = computed(() => {
    const info = this.roomInfo();
    if (!info) {
      return false;
    }
    return info.type === 'call' || this.isHost();
  });

  readonly isBackCamera = computed(() => {
    const activeId = this.activeCameraId();
    const cam = this.cameras().find((c) => c.deviceId === activeId);
    if (!cam) {
      return false;
    }
    const lower = `${cam.shortLabel} ${cam.rawLabel}`.toLowerCase();
    return (
      lower.includes('back') ||
      lower.includes('rear') ||
      lower.includes('environment') ||
      lower.includes('0.6x') ||
      lower.includes('2x') ||
      lower.includes('3x') ||
      lower.includes('5x') ||
      lower.includes('tele')
    );
  });

  readonly hostTile = computed(() => {
    const info = this.roomInfo();
    if (!info) {
      return null;
    }
    return (
      this.tiles().find((tile) => tile.identity === info.hostId) ?? null
    );
  });

  readonly callGridClass = computed(() => {
    const count = this.tiles().length;
    if (count <= 1) {
      return 'grid grid-cols-1 max-w-3xl mx-auto w-full gap-4';
    }
    if (count === 2) {
      return 'grid grid-cols-1 md:grid-cols-2 w-full gap-4';
    }
    return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 w-full gap-4';
  });

  constructor() {
    effect(() => {
      const user = this.auth.user();
      if (user && this.requiresAuth() && this.currentCode) {
        this.requiresAuth.set(false);
        void this.join(this.currentCode);
      }
    });

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const rawCode = params.get('code') ?? '';
        const code = rawCode.trim().toLowerCase();
        this.currentCode = code;
        if (!code) {
          this.loading.set(false);
          this.error.set('Missing room code.');
          return;
        }
        void this.join(code);
      });

    this.destroyRef.onDestroy(() => {
      this.leaving = true;
      this.disconnectRoom();
      if (this.copyTimer !== null) {
        clearTimeout(this.copyTimer);
      }
    });
  }

  async toggleMic(): Promise<void> {
    if (!this.lkRoom) {
      return;
    }
    const target = !this.micEnabled();
    try {
      await this.lkRoom.localParticipant.setMicrophoneEnabled(target);
      this.micEnabled.set(target);
      this.syncParticipants();
    } catch {
      this.mediaError.set('Unable to access microphone.');
    }
  }

  async toggleCam(): Promise<void> {
    if (!this.lkRoom) {
      return;
    }
    const target = !this.camEnabled();
    try {
      await this.lkRoom.localParticipant.setCameraEnabled(target);
      this.camEnabled.set(target);
      if (target) {
        await this.refreshCameras();
      }
      this.syncParticipants();
    } catch {
      this.mediaError.set('Unable to access camera.');
    }
  }

  async cycleCamera(): Promise<void> {
    const list = this.cameras();
    if (list.length < 2) {
      return;
    }
    const currentIdx = list.findIndex(
      (c) => c.deviceId === this.activeCameraId(),
    );
    const nextCam = list[(currentIdx + 1) % list.length];
    await this.selectCamera(nextCam.deviceId);
  }

  async selectCamera(deviceId: string): Promise<void> {
    if (!this.lkRoom || deviceId === this.activeCameraId()) {
      return;
    }
    this.switchingCamera.set(true);
    this.mediaError.set(null);
    try {
      await this.lkRoom.switchActiveDevice('videoinput', deviceId);
      this.activeCameraId.set(deviceId);
      this.syncParticipants();
    } catch {
      this.mediaError.set('Unable to switch camera.');
    } finally {
      this.switchingCamera.set(false);
    }
  }

  async unlockAudio(): Promise<void> {
    if (!this.lkRoom) {
      return;
    }
    await this.lkRoom.startAudio();
    this.needsAudioUnlock.set(!this.lkRoom.canPlaybackAudio);
  }

  async copyCode(): Promise<void> {
    const code = this.roomInfo()?.code;
    if (!code || !isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      this.copied.set(true);
      if (this.copyTimer !== null) {
        clearTimeout(this.copyTimer);
      }
      this.copyTimer = setTimeout(() => this.copied.set(false), 2000);
    } catch {
    }
  }

  leaveRoom(): void {
    this.leaving = true;
    this.disconnectRoom();
    void this.router.navigate(['/app']);
  }

  async endBroadcast(): Promise<void> {
    const code = this.roomInfo()?.code;
    if (!code) {
      return;
    }
    this.ending.set(true);
    try {
      await firstValueFrom(this.api.endRoom(code));
      this.leaving = true;
      this.disconnectRoom();
      await this.router.navigate(['/app']);
    } catch {
      this.mediaError.set('Failed to end broadcast.');
    } finally {
      this.ending.set(false);
    }
  }

  private async join(code: string): Promise<void> {
    const version = ++this.joinVersion;
    this.leaving = false;
    this.disconnectRoom();
    this.loading.set(true);
    this.error.set(null);
    this.mediaError.set(null);
    this.requiresAuth.set(false);
    this.roomInfo.set(null);
    this.tiles.set([]);
    this.micEnabled.set(false);
    this.camEnabled.set(false);
    this.cameras.set([]);
    this.activeCameraId.set(null);
    this.needsAudioUnlock.set(false);

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    await this.auth.loadSession();
    if (version !== this.joinVersion) {
      return;
    }

    try {
      const res = await firstValueFrom(this.api.joinRoom(code));
      if (version !== this.joinVersion) {
        return;
      }

      this.roomInfo.set(res.room);

      const lkRoom = new Room({
        adaptiveStream: true,
        dynacast: true,
        videoCaptureDefaults: {
          resolution: VideoPresets.h1080.resolution,
          facingMode: 'user',
        },
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        publishDefaults: {
          simulcast: true,
          videoSimulcastLayers: [VideoPresets.h540, VideoPresets.h720],
          videoEncoding: {
            maxBitrate: 3_500_000,
            maxFramerate: 30,
          },
          degradationPreference: 'maintain-resolution',
        },
      });
      this.lkRoom = lkRoom;

      lkRoom.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
        if (track.kind === Track.Kind.Audio && !participant.isLocal) {
          const el = track.attach();
          this.audioContainer()?.nativeElement.appendChild(el);
        }
        this.syncParticipants();
      });

      lkRoom.on(RoomEvent.TrackUnsubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          for (const el of track.detach()) {
            el.remove();
          }
        }
        this.syncParticipants();
      });

      lkRoom.on(RoomEvent.LocalTrackPublished, () => this.syncParticipants());
      lkRoom.on(RoomEvent.LocalTrackUnpublished, () => this.syncParticipants());
      lkRoom.on(RoomEvent.ParticipantConnected, () => this.syncParticipants());
      lkRoom.on(RoomEvent.ParticipantDisconnected, () =>
        this.syncParticipants(),
      );
      lkRoom.on(RoomEvent.TrackMuted, () => this.syncParticipants());
      lkRoom.on(RoomEvent.TrackUnmuted, () => this.syncParticipants());
      lkRoom.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        this.needsAudioUnlock.set(!lkRoom.canPlaybackAudio);
      });
      lkRoom.on(RoomEvent.Disconnected, () => {
        this.clearAudioElements();
        this.tiles.set([]);
        if (!this.leaving) {
          this.error.set('This room has ended or disconnected.');
        }
      });

      await lkRoom.connect(res.livekitUrl, res.token);
      if (version !== this.joinVersion) {
        void lkRoom.disconnect();
        return;
      }

      this.needsAudioUnlock.set(!lkRoom.canPlaybackAudio);

      const shouldPublish =
        res.room.type === 'call' || res.room.hostId === this.auth.user()?.id;

      if (shouldPublish) {
        try {
          await lkRoom.localParticipant.setCameraEnabled(true);
          this.camEnabled.set(true);
          await this.refreshCameras();
        } catch {
          this.camEnabled.set(false);
          this.mediaError.set(
            'Camera permission denied or device unavailable.',
          );
        }

        try {
          await lkRoom.localParticipant.setMicrophoneEnabled(true);
          this.micEnabled.set(true);
        } catch {
          this.micEnabled.set(false);
          this.mediaError.update((prev) =>
            prev
              ? 'Camera and microphone permissions denied or unavailable.'
              : 'Microphone permission denied or device unavailable.',
          );
        }
      }

      this.syncParticipants();
      this.loading.set(false);
    } catch (err: unknown) {
      if (version !== this.joinVersion) {
        return;
      }
      this.disconnectRoom();
      this.loading.set(false);

      if (err instanceof HttpErrorResponse) {
        if (err.status === 401) {
          this.requiresAuth.set(true);
          return;
        }
        if (err.status === 404) {
          this.error.set('Room not found or has ended.');
          return;
        }
        if (err.status === 400) {
          this.error.set('Invalid room code format.');
          return;
        }
      }
      this.error.set('Could not connect to the room.');
    }
  }

  private syncParticipants(): void {
    const lkRoom = this.lkRoom;
    if (!lkRoom) {
      this.tiles.set([]);
      return;
    }

    const participants: Participant[] = [
      lkRoom.localParticipant,
      ...Array.from(lkRoom.remoteParticipants.values()),
    ];

    this.tiles.set(
      participants.map((p) => {
        const videoPub = p.getTrackPublication(Track.Source.Camera);
        const audioPub = p.getTrackPublication(Track.Source.Microphone);
        const videoTrack =
          videoPub &&
          videoPub.track &&
          !videoPub.isMuted &&
          (p.isLocal || videoPub.isSubscribed)
            ? videoPub.track
            : undefined;

        return {
          identity: p.identity,
          name: p.name || (p.isLocal ? 'You' : 'Participant'),
          isLocal: p.isLocal,
          videoTrack,
          isAudioMuted: audioPub ? audioPub.isMuted : true,
        };
      }),
    );
  }

  private disconnectRoom(): void {
    if (this.lkRoom) {
      this.lkRoom.removeAllListeners();
      void this.lkRoom.disconnect();
      this.lkRoom = null;
    }
    this.clearAudioElements();
  }

  private async refreshCameras(): Promise<void> {
    if (
      !isPlatformBrowser(this.platformId) ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter(
        (d) => d.kind === 'videoinput' && Boolean(d.deviceId),
      );
      this.cameras.set(
        videoInputs.map((d, idx) => ({
          deviceId: d.deviceId,
          shortLabel: this.formatCameraLabel(d.label, idx),
          rawLabel: d.label || `Camera ${idx + 1}`,
        })),
      );

      const activeId =
        this.lkRoom?.localParticipant
          .getTrackPublication(Track.Source.Camera)
          ?.track?.mediaStreamTrack?.getSettings()?.deviceId ?? null;
      if (activeId) {
        this.activeCameraId.set(activeId);
      } else if (videoInputs.length > 0 && !this.activeCameraId()) {
        this.activeCameraId.set(videoInputs[0].deviceId);
      }
    } catch {
    }
  }

  private formatCameraLabel(label: string, index: number): string {
    const lower = label.toLowerCase();
    if (lower.includes('0.5') || lower.includes('0.6') || lower.includes('ultra')) {
      return '0.6x';
    }
    if (lower.includes('5x')) {
      return '5x';
    }
    if (lower.includes('3x')) {
      return '3x';
    }
    if (lower.includes('2x')) {
      return '2x';
    }
    if (lower.includes('tele')) {
      return 'Tele';
    }
    if (lower.includes('front') || lower.includes('facetime')) {
      return 'Front';
    }
    if (lower.includes('back') || lower.includes('rear')) {
      return 'Back';
    }
    return `Cam ${index + 1}`;
  }

  private clearAudioElements(): void {
    const container = this.audioContainer()?.nativeElement;
    if (container) {
      container.innerHTML = '';
    }
  }
}
