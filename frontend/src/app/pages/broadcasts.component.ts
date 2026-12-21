import { ThemeService } from '../core/theme.service';
import { OrbitComponent } from '../orbit.component';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { BroadcastItem } from '../core/models';



const PAGE_SIZE = 20;

@Component({
  selector: 'app-broadcasts',
  imports: [RouterLink, OrbitComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="wrap desk">

      <div class="between">
        @if(theme.orbit()){<h1>On <em>air.</em></h1>} @else {<h1>Live broadcasts</h1>}
        <button class="pill outline" (click)="fetchBroadcasts()" [disabled]="loading()">Refresh</button>
      </div>
      @if(loading()){<div class="empty" role="status">Finding live broadcasts…</div>}
      @else if(error()){<div class="empty" role="alert">{{error()}} Use Refresh to try again.</div>}
      @else {
        @for(item of broadcasts(); track item.code){
          <a class="listing" [routerLink]="['/room',item.code]">
            <small><i class="dot"></i> Live</small>
            <h2>{{item.title || 'Untitled broadcast'}}</h2>
            <p>Hosted by {{item.hostName}}</p><span>Watch</span>
          </a>
        } @empty {
          <section class="empty">
            <div><h2>{{offset() ? 'End of the list.' : 'No live broadcasts'}}</h2>
            <p>{{offset() ? 'Go back to see earlier broadcasts.' : 'Check back later or start your own.'}}</p>
            <a class="pill blue" routerLink="/app">Go to home</a></div>

            @if(theme.orbit()){<astro-orbit/>}
          </section>
        }
        @if(offset() || hasMore()){
          <div class="between paging"><button (click)="prevPage()" [disabled]="!offset()">← Previous</button>
          <button (click)="nextPage()" [disabled]="!hasMore()">Next →</button></div>
        }
      }
    </main>
  `,
})
export class BroadcastsComponent implements OnInit, OnDestroy {
  private refreshTimer?: number;
  private request = 0;
  readonly theme = inject(ThemeService);
  private readonly api = inject(ApiService);

  readonly broadcasts = signal<BroadcastItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly offset = signal(0);
  readonly hasMore = signal(false);

  ngOnInit(): void {
    void this.fetchBroadcasts();
    this.refreshTimer = window.setInterval(() => {
      if (!document.hidden && !this.loading()) void this.fetchBroadcasts(true);
    }, 10_000);
  }

  ngOnDestroy(): void {
    window.clearInterval(this.refreshTimer);
  }

  async fetchBroadcasts(background = false): Promise<void> {
    const request = ++this.request;
    if (!background) this.loading.set(true);
    try {
      const res = await firstValueFrom(
        this.api.listBroadcasts(PAGE_SIZE, this.offset()),
      );
      if (request !== this.request) return;
      this.error.set(null);
      this.broadcasts.set(res.broadcasts);
      this.hasMore.set(res.broadcasts.length === PAGE_SIZE);
    } catch {
      if (request === this.request) this.error.set('Could not load live broadcasts.');
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  prevPage(): void {
    const nextOffset = Math.max(0, this.offset() - PAGE_SIZE);
    this.offset.set(nextOffset);
    void this.fetchBroadcasts();
  }

  nextPage(): void {
    if (!this.hasMore()) {
      return;
    }
    this.offset.set(this.offset() + PAGE_SIZE);
    void this.fetchBroadcasts();
  }
}
