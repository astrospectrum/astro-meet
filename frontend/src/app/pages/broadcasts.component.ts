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
    <div class="w-full max-w-5xl mx-auto p-6 md:p-10">
      <div class="flex items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
        <h1 class="text-xl font-semibold tracking-tight text-[#0F172A]">
          Live Broadcasts
        </h1>
        <button
          type="button"
          (click)="fetchBroadcasts()"
          [disabled]="loading()"
          class="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          Refresh
        </button>
      </div>

      @if (loading()) {
        <div class="mt-8 bg-white border border-[#E2E8F0] rounded-lg p-8 text-center text-sm text-slate-500">
          Loading live broadcasts...
        </div>
      } @else if (error()) {
        <div class="mt-8 bg-white border border-red-300 rounded-lg p-6 flex items-center justify-between gap-4">
          <span class="text-sm text-red-700">{{ error() }}</span>
          <button
            type="button"
            (click)="fetchBroadcasts()"
            class="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] hover:bg-slate-50 cursor-pointer"
          >
            Retry
          </button>
        </div>
      } @else if (broadcasts().length === 0) {
        <div class="mt-8 bg-white border border-[#E2E8F0] rounded-lg p-10 text-center text-sm text-slate-500">
          No live broadcasts right now
        </div>
      } @else {
        <div class="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          @for (item of broadcasts(); track item.code) {
            <article class="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between">
              <div>
                <div class="text-xs font-mono uppercase tracking-wider text-slate-500">
                  Live
                </div>
                <h2 class="mt-2 text-base font-semibold text-[#0F172A] break-words">
                  {{ item.title || 'Untitled Broadcast' }}
                </h2>
                <p class="mt-1 text-sm text-slate-600 truncate">
                  {{ item.hostName }}
                </p>
              </div>

              <div class="mt-5 pt-4 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                <span class="text-xs font-mono text-slate-500">
                  {{ item.code }}
                </span>
                <a
                  [routerLink]="['/room', item.code]"
                  class="px-3.5 py-1.5 text-xs font-medium bg-[#0F172A] text-white rounded-md hover:bg-slate-800 transition-colors"
                >
                  Watch
                </a>
              </div>
            </article>
          }
        </div>

        @if (offset() > 0 || hasMore()) {
          <div class="mt-6 flex items-center justify-end gap-2">
            <button
              type="button"
              (click)="prevPage()"
              [disabled]="offset() === 0 || loading()"
              class="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              (click)="nextPage()"
              [disabled]="!hasMore() || loading()"
              class="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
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
