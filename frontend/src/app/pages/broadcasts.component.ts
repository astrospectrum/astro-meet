import {
  ChangeDetectionStrategy,
  Component,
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
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="w-full max-w-6xl mx-auto p-6 md:p-12">
      <div class="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E2DFD7]">
        <div>
          <div class="text-[11px] font-mono uppercase tracking-[0.22em] text-[#5B616E]">
            Public Directory
          </div>
          <h1 class="mt-2 text-3xl sm:text-4xl font-semibold tracking-[-0.035em] text-[#0A0C10]">
            Live Broadcasts
          </h1>
        </div>
        <button
          type="button"
          (click)="fetchBroadcasts()"
          [disabled]="loading()"
          class="px-4 py-2 text-xs font-mono uppercase tracking-[0.14em] bg-white border border-[#D8D4CA] rounded-full text-[#0A0C10] hover:border-[#0A0C10] disabled:opacity-50 transition-colors cursor-pointer"
        >
          Refresh
        </button>
      </div>

      @if (loading()) {
        <div class="mt-8 bg-white border border-[#E2DFD7] rounded-2xl p-12 text-center text-sm font-mono text-[#5B616E]">
          Loading live broadcasts...
        </div>
      } @else if (error()) {
        <div class="mt-8 bg-white border border-red-300 rounded-2xl p-6 flex items-center justify-between gap-4">
          <span class="text-sm text-red-700">{{ error() }}</span>
          <button
            type="button"
            (click)="fetchBroadcasts()"
            class="px-4 py-2 text-xs font-mono uppercase tracking-[0.14em] bg-white border border-[#D8D4CA] rounded-full text-[#0A0C10] hover:border-[#0A0C10] cursor-pointer"
          >
            Retry
          </button>
        </div>
      } @else if (broadcasts().length === 0) {
        <div class="mt-8 bg-white border border-[#E2DFD7] rounded-2xl p-14 text-center">
          <p class="text-base font-medium text-[#0A0C10]">
            No live broadcasts right now
          </p>
          <a
            routerLink="/app"
            class="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 transition-colors"
          >
            <span>Start a Broadcast</span>
            <span>→</span>
          </a>
        </div>
      } @else {
        <div class="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          @for (item of broadcasts(); track item.code) {
            <article class="group bg-white border border-[#E2DFD7] hover:border-[#0A0C10] rounded-2xl p-6 flex flex-col justify-between transition-colors duration-200">
              <div>
                <div class="flex items-center justify-between">
                  <span class="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-[#0A0C10]">
                    <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span>Live</span>
                  </span>
                  <span class="text-[11px] font-mono text-[#8C929E]">
                    {{ item.code }}
                  </span>
                </div>
                <h2 class="mt-5 text-lg font-semibold tracking-tight text-[#0A0C10] break-words">
                  {{ item.title || 'Untitled Broadcast' }}
                </h2>
                <p class="mt-1.5 text-sm text-[#5B616E] truncate">
                  {{ item.hostName }}
                </p>
              </div>

              <div class="mt-6 pt-4 border-t border-[#E2DFD7]">
                <a
                  [routerLink]="['/room', item.code]"
                  class="w-full px-4 py-2.5 text-xs font-mono uppercase tracking-[0.14em] bg-[#0A0C10] text-[#F6F5F1] rounded-full hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                >
                  <span>Watch</span>
                  <span>→</span>
                </a>
              </div>
            </article>
          }
        </div>

        @if (offset() > 0 || hasMore()) {
          <div class="mt-8 flex items-center justify-end gap-2.5">
            <button
              type="button"
              (click)="prevPage()"
              [disabled]="offset() === 0 || loading()"
              class="px-4 py-2 text-xs font-mono uppercase tracking-[0.14em] bg-white border border-[#D8D4CA] rounded-full text-[#0A0C10] hover:border-[#0A0C10] disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              (click)="nextPage()"
              [disabled]="!hasMore() || loading()"
              class="px-4 py-2 text-xs font-mono uppercase tracking-[0.14em] bg-white border border-[#D8D4CA] rounded-full text-[#0A0C10] hover:border-[#0A0C10] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        }
      }
    </div>
  `,
})
export class BroadcastsComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly broadcasts = signal<BroadcastItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly offset = signal(0);
  readonly hasMore = signal(false);

  ngOnInit(): void {
    void this.fetchBroadcasts();
  }

  async fetchBroadcasts(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(
        this.api.listBroadcasts(PAGE_SIZE, this.offset()),
      );
      this.broadcasts.set(res.broadcasts);
      this.hasMore.set(res.broadcasts.length === PAGE_SIZE);
    } catch {
      this.error.set('Could not load live broadcasts.');
    } finally {
      this.loading.set(false);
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
