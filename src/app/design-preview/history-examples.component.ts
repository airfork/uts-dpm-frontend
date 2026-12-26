import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { LedgerComponent, LedgerRecord } from '../ui/ledger/ledger.component';

@Component({
  selector: 'app-history-examples',
  standalone: true,
  imports: [LedgerComponent],
  template: `
    <section aria-labelledby="history-heading" class="stack">
      <h2 id="history-heading">Record history</h2>
      <div class="field">
        <label for="history-filter">Filter by DPM type</label>
        <input
          #filter
          id="history-filter"
          class="control"
          type="search"
          [value]="query()"
          (input)="ledger.reset(); query.set(filter.value)"
        />
        @if (query()) {
          <button
            class="action"
            type="button"
            (click)="ledger.reset(); query.set(''); filter.focus()"
          >
            Clear filter
          </button>
        }
      </div>
      <app-ledger
        #ledger
        [records]="matches()"
        emptyMessage="No matching records."
        [selectedId]="params().get('record')"
        (selectedIdChange)="navigate($event)"
      />
    </section>
  `,
})
export class HistoryExamplesComponent {
  private readonly router = inject(Router);
  readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  readonly query = signal('');
  private readonly examples: LedgerRecord[] = Array.from({ length: 53 }, (_, index) => ({
    id: String(index + 1),
    reference: 'DPM-' + (index + 1),
    shiftDate: (index < 27 ? 'Dec ' : 'Nov ') + (27 - (index % 27)) + ', 2026',
    name: index % 2 ? 'Late arrival' : 'Picked up block',
    block: index % 2 ? 'EB3' : '14',
    points: index % 2 ? -1 : 2,
    notes:
      index % 2 ? 'Arrived three minutes after the scheduled start.' : 'Covered an open shift.',
  }));
  readonly matches = computed(() => {
    const filter = this.query().trim().toLowerCase();
    return this.examples.filter((row) => row.name.toLowerCase().includes(filter));
  });

  navigate(record: string | null): void {
    void this.router.navigate([], {
      queryParams: { record },
      queryParamsHandling: 'merge',
      replaceUrl: record === null,
    });
  }
}
