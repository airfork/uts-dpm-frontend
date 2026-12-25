import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  model,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';

export interface LedgerRecord {
  id: string;
  reference: string;
  shiftDate: string;
  name: string;
  block: string;
  points: number | null;
  notes: string;
}

let ledgerCount = 0;

@Component({
  selector: 'app-ledger',
  standalone: true,
  host: { role: 'region', 'aria-label': 'Records', tabindex: '-1' },
  imports: [SignedPointsPipe],
  templateUrl: './ledger.component.html',
  styles: `
    :host {
      display: block;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .amount {
      text-align: right;
    }
    .extra p {
      white-space: pre-wrap;
    }
    @media (min-width: 42.501rem) {
      .ledger.record,
      .ledger.headings {
        grid-template-columns: 7rem minmax(0, 1fr) 4rem 6rem 1.25rem;
      }
    }
  `,
})
export class LedgerComponent {
  /** Already authorized, filtered and ordered. IDs must be unique within the list. */
  readonly records = input.required<readonly LedgerRecord[]>();
  readonly selectedId = model<string | null>(null);
  readonly emptyMessage = input('No records.');
  readonly prefix = 'ledger-' + ++ledgerCount + '-';
  readonly desktopSize = signal(10);
  private readonly compact = toSignal(inject(BreakpointObserver).observe('(max-width: 42.5rem)'), {
    requireSync: true,
  });
  readonly size = computed(() => (this.compact().matches ? 10 : this.desktopSize()));

  // A collapsed row is still a reading position, including after browser Back.
  private readonly anchor = linkedSignal<readonly LedgerRecord[], string | null>({
    source: this.records,
    computation: (rows, previous) => {
      if (!previous?.value) return null;
      if (rows.some((row) => row.id === previous.value)) return previous.value;
      const index = previous.source.findIndex((row) => row.id === previous.value);
      return rows[Math.min(index, rows.length - 1)]?.id ?? null;
    },
  });
  readonly missing = computed(
    () => this.selectedId() !== null && !this.records().some((row) => row.id === this.selectedId())
  );
  readonly start = computed(() => {
    const id = this.missing() ? this.anchor() : (this.selectedId() ?? this.anchor());
    const index = this.records().findIndex((row) => row.id === id);
    return Math.floor(Math.max(0, index) / this.size()) * this.size();
  });
  readonly visible = computed(() => this.records().slice(this.start(), this.start() + this.size()));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('summary');
  private readonly back = viewChild<ElementRef<HTMLButtonElement>>('back');

  constructor() {
    // Only an explicit selection, changed availability or page-size reflow should
    // move focus. Refreshing an unchanged list must not interrupt another task.
    let previous: string | null = null;
    afterRenderEffect(() => {
      const selected = this.selectedId();
      const missing = this.missing();
      this.compact();
      this.size();
      untracked(() => {
        if (missing) this.back()?.nativeElement.focus();
        else if (selected !== null) {
          this.anchor.set(selected);
          this.reveal(selected);
        } else if (
          previous !== null ||
          this.buttons().some((button) => button.nativeElement.matches(':focus'))
        ) {
          this.reveal(this.anchor());
        }
      });
      previous = selected;
    });
  }

  remember(id: string): void {
    if (this.selectedId() === null) this.anchor.set(id);
  }

  dismissMissing(): void {
    this.reset();
    this.host.nativeElement.focus();
  }

  reset(): void {
    this.anchor.set(null);
    this.selectedId.set(null);
  }

  turn(delta: number): void {
    const id = this.records()[this.start() + delta * this.size()].id;
    this.anchor.set(id);
    this.selectedId.set(null);
    afterNextRender(() => this.reveal(id), { injector: this.injector });
  }

  private reveal(id: string | null): void {
    const index = this.visible().findIndex((row) => row.id === id);
    const button = this.buttons()[index]?.nativeElement;
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: 'nearest' });
  }
}
