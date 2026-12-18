import { signal } from '@angular/core';
import { Socket } from 'socket.io-client';

interface Message {
  id: string;
  sender: string;
  host: boolean;
  name: string;
  text: string;
  kind: string;
  time: number;
}

export class RoomActivity {
  readonly emoji = ['❤️', '👏', '🔥', '😂', '👍', '🎉'];
  readonly messages = signal<Message[]>([]);
  readonly floating = signal<Message[]>([]);
  readonly warning = signal('');
  readonly audience = signal(0);
  readonly connected = signal(false);
  readonly panel = signal('');
  readonly unread = signal(0);
  readonly speakers = signal(new Set<string>());
  private readonly expiry = new Map<string, ReturnType<typeof setTimeout>>();

  private updateSpeaker(id: string, active: boolean) {
    clearTimeout(this.expiry.get(id));
    this.expiry.delete(id);
    if (active)
      this.expiry.set(
        id,
        setTimeout(() => this.updateSpeaker(id, false), 3000),
      );
    if (this.speakers().has(id) === active) return;
    const next = new Set(this.speakers());
    if (active) next.add(id);
    else next.delete(id);
    this.speakers.set(next);
  }

  private resetSpeakers() {
    this.expiry.forEach((timer) => clearTimeout(timer));
    this.expiry.clear();
    this.speakers.set(new Set());
  }

  readonly quality = signal('');
  private socket?: Socket;
  private poll?: ReturnType<typeof setInterval>;
  private warningTimeout?: ReturnType<typeof setTimeout>;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private history = new Map<string, { bytes: number; time: number; received: number; lost: number }>();

  toggle(name: string) {
    this.panel.set(this.panel() === name ? '' : name);
    if (name === 'chat') this.unread.set(0);
  }

  post(text: string, kind = 'chat') {
    if (!this.socket?.connected || !text.trim()) return;
    this.socket.emit('social', { kind, text: text.trim() });
  }

  bind(socket: Socket, stats: () => Promise<RTCStatsReport[]>) {
    this.socket = socket;
    socket.on('connect', () => this.connected.set(true));
    socket.on('disconnect', () => {
      this.resetSpeakers();
      this.connected.set(false);
      this.audience.set(0);
      this.quality.set('');
      this.history.clear();
    });
    socket.on('speaker', ({ id, active }) => this.updateSpeaker(id, active));
    socket.on('audience', (n) => this.audience.set(n));
    socket.on('social-limit', () => {
      this.warning.set('Slow down and try again in a moment.');
      clearTimeout(this.warningTimeout);
      this.warningTimeout = setTimeout(() => this.warning.set(''), 4000);
    });
    socket.on('social', (m: Message) => {
      if (m.kind === 'chat') {
        this.messages.update((list) => [m, ...list.slice(0, 99)]);
        if (this.panel() !== 'chat') this.unread.update((v) => v + 1);
        return;
      }
      this.floating.update((list) => [...list.slice(-5), m]);
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        this.floating.update((list) => list.filter((item) => item !== m));
      }, 2600);
      this.timers.add(timer);
    });
    this.poll = setInterval(async () => {
      if (!socket.connected) return;
      try {
        const reports = await stats();
        if (socket !== this.socket || !socket.connected) return;
        this.measure(reports);
      } catch {
        if (this.socket === socket) this.quality.set('');
      }
    }, 2500);
  }

  private measure(reports: RTCStatsReport[]) {
    let kbps = 0,
      rtt = -1,
      loss = -1;
    const next = new Map<string, { bytes: number; time: number; received: number; lost: number }>();
    reports.forEach((report, i) =>
      report.forEach((row) => {
        if (
          row.type === 'candidate-pair' &&
          row.state === 'succeeded' &&
          row.nominated &&
          row.currentRoundTripTime != null
        )
          rtt = Math.max(rtt, Math.round(row.currentRoundTripTime * 1000));
        if (row.type === 'remote-inbound-rtp' && row.fractionLost != null)
          loss = Math.max(loss, row.fractionLost * 100);
        if (!['inbound-rtp', 'outbound-rtp'].includes(row.type)) return;
        const key = i + '-' + row.id;
        const old = this.history.get(key);
        const bytes = row.bytesSent ?? row.bytesReceived ?? 0,
          received = row.packetsReceived ?? 0,
          lost = row.packetsLost ?? 0;
        next.set(key, { bytes, time: row.timestamp, received, lost });
        if (!old || row.timestamp <= old.time) return;
        kbps += (Math.max(0, bytes - old.bytes) * 8) / (row.timestamp - old.time);
        const dropped = Math.max(0, lost - old.lost),
          packets = received - old.received + dropped;
        if (packets > 0) loss = Math.max(loss, (100 * dropped) / packets);
      }),
    );
    this.history = next;
    const grade =
      rtt > 300 || loss > 5 ? 'Poor' : rtt > 150 || loss > 2 ? 'Fair' : rtt >= 0 || loss >= 0 ? 'Good' : '';
    this.quality.set(
      [
        grade,
        rtt >= 0 ? rtt + ' ms' : '',
        loss >= 0 ? loss.toFixed(1) + '% loss' : '',
        kbps > 0 ? Math.round(kbps) + ' kbps' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    );
  }

  close() {
    this.resetSpeakers();
    this.socket = undefined;
    clearInterval(this.poll);
    clearTimeout(this.warningTimeout);
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.history.clear();
    this.quality.set('');
    this.connected.set(false);
    this.audience.set(0);
    this.panel.set('');
    this.messages.set([]);
    this.floating.set([]);
    this.unread.set(0);
    this.warning.set('');
  }
}
