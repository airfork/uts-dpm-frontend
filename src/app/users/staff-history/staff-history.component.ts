import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BalanceInput } from '../../models/balance';
import { StaffEvent, StaffHistory } from '../../models/roster';
import { AuthService } from '../../services/auth.service';
import { RosterService } from '../../services/roster.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { LedgerComponent, LedgerPageRequest, LedgerRecord } from '../../ui/ledger/ledger.component';
import { NoticeComponent } from '../../ui/notice/notice.component';

interface ReadingPosition {
  personId: number;
  search: string;
  status: string;
  anchor: string | null;
  desktopSize: number;
  scroll?: number;
}

const points = new SignedPointsPipe();
const calendar = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'medium' });
const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

function date(value: string, format = eastern) {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? format.format(parsed) : 'Unavailable';
}

function record(row: StaffEvent): LedgerRecord {
  const facts = [
    { label: 'Status', value: row.status },
    { label: 'Recorded points', value: points.transform(row.points) },
    { label: 'Applied points', value: points.transform(row.applied) },
    { label: 'Original suggestion', value: points.transform(row.suggestion) },
    { label: 'Group', value: row.groupName || 'Unavailable' },
    {
      label: 'Shift time',
      value: (row.startTime || 'Unavailable') + '–' + (row.endTime || 'Unavailable'),
    },
    { label: 'Location', value: row.location || 'Unavailable' },
    { label: 'Entered', value: date(row.createdAt) },
    {
      label: 'Submitted by',
      value: [row.authorName || 'Unavailable', row.authorId ? 'Account #' + row.authorId : null]
        .filter(Boolean)
        .join(' · '),
    },
    { label: 'Source', value: row.source || 'Unavailable' },
    { label: 'Reference', value: 'DPM-' + row.id },
  ];
  if (row.reset) {
    facts.push({
      label: 'Part-time balance reset',
      value: ['Account #' + row.reset.actorId, date(row.reset.occurredAt)].join(' · '),
    });
  }
  if (row.closure) {
    facts.push({
      label: 'Administrative closure',
      value: [
        'Full-time conversion',
        'Account ' + row.closure.actorId,
        date(row.closure.occurredAt),
      ].join(' · '),
    });
  }
  row.decisions.forEach((decision, i) => {
    facts.push({
      label: 'Decision ' + (i + 1),
      value: [
        decision.decision,
        'Account ' + decision.actorId,
        date(decision.decidedAt),
        'Adjustment ' + points.transform(decision.adjustment),
      ].join(' · '),
    });
  });
  return {
    id: String(row.id),
    reference: 'DPM-' + row.id + ' · ' + row.status,
    shiftDate: date(row.date, calendar),
    name: row.typeName || 'Unavailable',
    points: row.points,
    block: row.block || 'Unavailable',
    notes: row.notes ?? '',
    facts,
  };
}

@Component({
  selector: 'app-staff-history',
  templateUrl: './staff-history.component.html',
  imports: [RouterLink, LedgerComponent, NoticeComponent, SignedPointsPipe],
  host: {
    '[attr.role]': "admin ? null : 'main'",
    '(window:pageshow)': 'restore($event)',
    '(window:pagehide)': 'suspended.set(true)',
    '(document:visibilitychange)': 'resumeTab()',
  },
  styles: `
    :host {
      display: block;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .filters {
      display: flex;
      align-items: end;
      flex-wrap: wrap;
      gap: var(--space-4);
    }
    .field {
      flex: 1 1 15rem;
    }
    .field:first-child {
      flex-grow: 2;
    }
    .identity small {
      display: block;
      margin-top: var(--space-1);
    }
    .review {
      margin-top: var(--space-3);
    }
  `,
})
export class StaffHistoryComponent {
  readonly personId = input<number>();
  readonly accessLost = output<void>();
  readonly refreshVersion = input(0);
  readonly receiptOpen = input(false);
  readonly reverseApproval = output<BalanceInput>();
  protected readonly retainFocus = signal(false);
  private readonly injector = inject(Injector);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly roster = inject(RosterService);
  private readonly owner = this.auth.userData.accountId;
  protected readonly admin = this.auth.userData.role === 'ADMIN';
  protected readonly suspended = signal(false);
  protected readonly active = computed(() => {
    const user = this.auth.userData;
    return (
      !this.suspended() &&
      user.accountId === this.owner &&
      !user.changeRequired &&
      user.role === (this.admin ? 'ADMIN' : 'MANAGER')
    );
  });
  private readonly params = toSignal(this.route.params, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  // Only a profile may supply an input. Router input binding also sees query strings.
  private readonly id = computed(() => {
    const raw = this.params()['id'];
    const id = this.admin ? this.personId() : /^[1-9]\d*$/.test(raw) ? Number(raw) : undefined;
    return id && id > 0 && Number.isSafeInteger(id) ? id : null;
  });
  protected readonly selected = computed(() => {
    const ids = this.query().getAll('dpm');
    return ids.length === 0 ? null : ids.length === 1 && /^[1-9]\d*$/.test(ids[0]) ? ids[0] : '';
  });
  // Each recipient starts with a distinct position, including two first visits.
  private readonly saved = computed<ReadingPosition>(() => {
    const personId = this.id() ?? 0;
    const saved = untracked(() => this.auth.taskState<ReadingPosition>('staffHistory'));
    return saved?.personId === personId
      ? saved
      : { personId, search: '', status: '', anchor: null, desktopSize: 10 };
  });
  protected readonly search = linkedSignal(() => this.saved().search);
  protected readonly status = linkedSignal(() => this.saved().status);
  protected readonly anchor = linkedSignal(() => this.saved().anchor);
  protected readonly desktopSize = linkedSignal(() => this.saved().desktopSize);
  private readonly scroll = linkedSignal(() => this.saved().scroll);
  private readonly dismissing = linkedSignal({
    source: () => [this.id(), this.selected()],
    computation: () => false,
  });
  protected readonly statuses = [
    'Pending',
    'Approved',
    'Denied',
    'Reversed',
    'Hidden',
    'Closed',
    'Closed · reason unavailable',
  ];
  protected readonly history = signal<StaffHistory | null>(null);
  protected readonly failure = signal<'unavailable' | 'error' | null>(null);
  protected readonly records = computed(() =>
    (this.history()?.rows ?? []).filter((row) => this.matches(row)).map(record)
  );
  protected readonly pending = computed(
    () =>
      this.admin &&
      this.history()?.rows.some(
        (row) => String(row.id) === this.selected() && row.status === 'Pending'
      )
  );
  protected readonly reversal = computed<BalanceInput | null>(() => {
    const history = this.history();
    if (!this.admin || !history || !this.active() || this.receiptOpen()) return null;
    const row = history.rows.find((item) => String(item.id) === this.selected());
    const accountRevision = history.person.revision;
    if (
      !row ||
      row.status !== 'Approved' ||
      !Number.isInteger(row.points) ||
      !Number.isInteger(history.person.points) ||
      accountRevision === undefined ||
      row.revision === undefined ||
      !Number.isSafeInteger(row.revision)
    )
      return null;
    return {
      kind: 'REVERSE',
      recipientId: history.person.id,
      accountRevision,
      eventId: row.id,
      eventRevision: row.revision,
    };
  });

  private readonly revision = signal(0);

  constructor() {
    let previousVersion = this.refreshVersion();
    let returningToList = false;
    effect((onCleanup) => {
      const id = this.id();
      const selected = this.selected();
      this.revision();
      const version = this.refreshVersion();
      const correcting = this.admin && version !== previousVersion;
      previousVersion = version;
      const previousRows = correcting ? untracked(this.records) : [];
      this.retainFocus.set(correcting || returningToList);
      returningToList = false;
      this.history.set(null);
      this.failure.set(null);
      if (!this.active() || this.dismissing()) return;
      if (!id) {
        this.unavailable();
        return;
      }
      const read = this.roster.history(id).subscribe({
        next: (result) => {
          if (!result?.person || !Array.isArray(result.rows)) {
            this.failure.set('error');
            return;
          }
          // A demoted admin may still be assigned to this person. The server
          // includes a revision only in the admin projection, including zero.
          const { person } = result;
          const inScope = this.admin
            ? Number.isSafeInteger(person.revision)
            : person.revision === undefined && person.assignedToMe;
          if (person.id !== id || !inScope) {
            this.unavailable();
            return;
          }
          const target = result.rows.find((row) => String(row.id) === selected);
          // Keep an active filter if a correction removes this row from it.
          // The receipt retains focus until the admin acknowledges it.
          if (correcting && target && !this.matches(target)) {
            const position = previousRows.findIndex((row) => row.id === selected);
            const matches = result.rows.filter((row) => this.matches(row));
            const survivor = matches[Math.min(Math.max(0, position), matches.length - 1)];
            this.anchor.set(survivor ? String(survivor.id) : null);
            this.scroll.set(undefined);
            returningToList = true;
            this.reloadList();
            return;
          }
          if (target) {
            // An explicit bookmark takes priority over a filter from an earlier visit.
            if (!this.matches(target)) {
              this.search.set('');
              this.status.set('');
            }
            this.anchor.set(selected);
          }
          this.history.set(result);
          const scroll = this.scroll();
          if (
            selected === null &&
            scroll !== undefined &&
            this.records().some((row) => row.id === this.anchor())
          ) {
            afterNextRender(() => window.scrollTo({ top: scroll, behavior: 'instant' }), {
              injector: this.injector,
            });
            this.scroll.set(undefined);
          }
        },
        error: (error) => {
          if ([401, 403, 404].includes(error.status)) this.unavailable();
          else this.failure.set('error');
        },
      });
      onCleanup(() => read.unsubscribe());
    });
    effect(() => {
      const personId = this.id();
      if (!personId || !this.active() || this.failure() === 'unavailable') return;
      const position: ReadingPosition = {
        personId,
        search: this.search(),
        status: this.status(),
        anchor: this.anchor(),
        desktopSize: this.desktopSize(),
        scroll: this.scroll(),
      };
      untracked(() => this.auth.rememberTask('staffHistory', this.owner, position, false));
    });
  }

  private unavailable() {
    this.failure.set('unavailable');
    this.search.set('');
    this.status.set('');
    this.anchor.set(null);
    this.auth.rememberTask('staffHistory', this.owner, null, false);
    this.accessLost.emit();
  }

  private matches(row: StaffEvent) {
    const query = this.search().trim().toLowerCase();
    return (
      (!this.status() || this.status() === row.status) &&
      [row.typeName, row.groupName, row.block, row.location, 'DPM-' + row.id].some((v) =>
        v?.toLowerCase().includes(query)
      )
    );
  }

  protected filter(search: string, status: string) {
    this.search.set(search);
    this.status.set(status);
    this.anchor.set(null);
    this.scroll.set(undefined);
    this.reloadList();
  }

  protected requestPage({ anchor, desktopSize }: LedgerPageRequest) {
    this.anchor.set(anchor);
    this.scroll.set(undefined);
    if (desktopSize !== undefined) {
      this.desktopSize.set(desktopSize);
      this.refresh();
    } else this.reloadList();
  }

  private reloadList() {
    if (this.selected() === null) this.refresh();
    else if (!this.dismissing()) {
      // Cancel a slow record read even while the router rechecks the list route.
      this.dismissing.set(true);
      this.navigate(null);
    }
  }

  protected navigate(dpm: string | null) {
    if (dpm !== null && this.selected() === null) this.scroll.set(window.scrollY);
    const path = this.admin ? '/users' : '/drivers';
    const queryParams = this.admin ? { tab: 'dpms', dpm } : { dpm };
    void this.router.navigate([path, this.id()], { queryParams, replaceUrl: dpm === null });
  }

  protected refresh() {
    this.revision.update((n) => n + 1);
  }
  protected restore(event: PageTransitionEvent) {
    this.suspended.set(false);
    if (event.persisted) this.refresh();
  }
  protected resumeTab() {
    if (document.visibilityState === 'visible') this.refresh();
  }
}
