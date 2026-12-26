import { NgTemplateOutlet } from '@angular/common';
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
  output,
  TemplateRef,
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
  enteredDate?: string;
  facts?: readonly { label: string; value: string }[];
}

export interface LedgerPageRequest {
  anchor: string;
  desktopSize?: number;
}

let ledgerCount = 0;

@Component({
  selector: 'app-ledger',
  standalone: true,
  host: { role: 'region', 'aria-label': 'Records', tabindex: '-1' },
  imports: [NgTemplateOutlet, SignedPointsPipe],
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
    .name small,
    .shift-label {
      display: block;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
      gap: var(--space-3) var(--space-4);
      margin-bottom: var(--space-3);
    }
    dt,
    .notes-label {
      color: var(--muted);
      font-size: var(--small);
      font-weight: 600;
    }
    .extra p {
      white-space: pre-wrap;
    }
    @media (min-width: 42.501rem) {
      .shift-label {
        display: none;
      }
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
  // The parent confirms the selected ID. A click alone must not reveal a
  // stale detail while the owner rechecks an authorized route.
  readonly selectedId = input<string | null>(null);
  readonly selectedIdChange = output<string | null>();
  readonly detailActions = input<TemplateRef<unknown> | null>(null);
  // Let the parent keep focus in a receipt across refreshes and responsive reflow.
  readonly deferFocus = input(false);
  readonly restoreId = input<string | null>(null);
  readonly positionChange = output<string | null>();
  readonly emptyMessage = input('No records.');
  readonly prefix = 'ledger-' + ++ledgerCount + '-';
  readonly backLabel = input('Back to records');
  readonly desktopSize = model(10);
  // Staff history must recheck access before revealing a different slice.
  readonly recheckPages = input(false);
  readonly pageRequest = output<LedgerPageRequest>();
  private readonly compact = toSignal(inject(BreakpointObserver).observe('(max-width: 42.5rem)'), {
    requireSync: true,
  });
  private readonly initialCompact = this.compact().matches;
  readonly size = computed(() => {
    const compact = this.recheckPages() ? this.initialCompact : this.compact().matches;
    return compact ? 10 : this.desktopSize();
  });

  // A collapsed row is still a reading position, including after browser Back.
  private readonly anchor = linkedSignal<readonly LedgerRecord[], string | null>({
    source: this.records,
    computation: (rows, previous) => {
      if (!previous) {
        const id = untracked(this.restoreId);
        return rows.some((row) => row.id === id) ? id : null;
      }
      if (!previous.value) return null;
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
    let previous: string | null | undefined;
    afterRenderEffect(() => {
      const selected = this.selectedId();
      const missing = this.missing();
      const compact = this.compact().matches;
      if (this.recheckPages() && this.initialCompact !== compact && this.desktopSize() !== 10) {
        // Keep the old slice until the authorized parent remounts the ledger.
        untracked(() => this.resize(this.desktopSize()));
        return;
      }
      this.size();
      untracked(() => {
        if (this.deferFocus()) {
          if (selected !== null && !missing) this.anchor.set(selected);
          return;
        }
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
    if (this.selectedId() === null) {
      this.anchor.set(id);
      this.positionChange.emit(id);
    }
  }

  dismissMissing(): void {
    this.reset();
    this.host.nativeElement.focus();
  }

  reset(): void {
    this.anchor.set(null);
    this.positionChange.emit(null);
    if (this.selectedId() !== null) this.selectedIdChange.emit(null);
  }

  resize(desktopSize: number): void {
    if (!this.recheckPages()) {
      this.desktopSize.set(desktopSize);
      return;
    }
    const anchor = this.anchor() ?? this.visible()[0]?.id;
    if (anchor) this.pageRequest.emit({ anchor, desktopSize });
  }

  turn(delta: number): void {
    const id = this.records()[this.start() + delta * this.size()].id;
    if (this.recheckPages()) {
      this.pageRequest.emit({ anchor: id });
      return;
    }
    this.anchor.set(id);
    this.positionChange.emit(id);
    if (this.selectedId() !== null) this.selectedIdChange.emit(null);
    afterNextRender(() => this.reveal(id), { injector: this.injector });
  }

  private reveal(id: string | null): void {
    const index = this.visible().findIndex((row) => row.id === id);
    const button = this.buttons()[index]?.nativeElement;
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: 'nearest' });
  }
}
