import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest, forkJoin, Subscription } from 'rxjs';
import { Person } from '../../models/roster';
import { AuthService } from '../../services/auth.service';
import { RosterService } from '../../services/roster.service';
import {
  bookmark,
  Draft,
  label,
  matches,
  pending,
  prepare,
  receiptLabel,
  Ticket,
  valid,
} from './transfer';

interface TransferTask {
  drafts: Record<string, Draft>;
  unresolved: Ticket[];
}

const empty: Draft = { search: '', ids: [], role: '', replacementId: null, all: false };
type Action = 'register' | 'retry' | 'execute' | 'check' | 'cancel';

@Component({
  selector: 'app-transfer',
  templateUrl: './transfer.component.html',
  styleUrl: './transfer.component.css',
  imports: [RouterLink],
  host: {
    '(keydown)': 'guardRepeat($event)',
    '(window:pageshow)': '$event.persisted && refresh()',
    '(document:visibilitychange)': 'resume()',
  },
})
export class TransferComponent {
  private readonly api = inject(RosterService);
  private readonly auth = inject(AuthService);
  private readonly owner = this.auth.userData.accountId;
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly task = this.auth.taskState<TransferTask>('transfer') ?? {
    drafts: {},
    unresolved: [],
  };
  private request?: Subscription;
  private readonly people = signal<Person[]>([]);
  protected readonly sourceId = signal(0);
  protected readonly only = signal<number | null>(null);
  protected readonly draft = signal(empty);
  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly reviewing = signal<string | null>(null);
  protected readonly busy = signal('');
  protected readonly failed = signal(false);
  protected readonly restored = signal(false);
  protected readonly ackFailed = signal(false);
  protected readonly label = label;
  protected readonly receiptLabel = receiptLabel;
  protected readonly source = computed(() =>
    this.people().find((row) => row.id === this.sourceId())
  );
  protected readonly reports = computed(() =>
    this.people().filter(
      (row) => row.managerId === this.sourceId() && (this.only() === null || row.id === this.only())
    )
  );
  protected readonly candidates = computed(() =>
    this.people().filter((row) => row.eligible && row.id !== this.sourceId())
  );
  protected readonly replacement = computed(() =>
    this.candidates().find((row) => row.id === this.draft().replacementId)
  );
  protected readonly allowRole = computed(
    () =>
      this.only() === null &&
      this.sourceId() !== this.owner &&
      ['Admin', 'Manager'].includes(this.source()?.role ?? '')
  );
  protected readonly all = computed(
    () => this.only() === null && (this.draft().all || !!this.draft().role)
  );
  protected readonly selected = computed(() => {
    if (this.only() !== null || this.all()) return this.reports();
    const ids = new Set(this.draft().ids);
    return this.reports().filter((row) => ids.has(row.id));
  });
  protected readonly total = computed(() => pending(this.selected()));
  protected readonly visible = computed(() => {
    const query = this.draft().search.trim().toLowerCase();
    return this.all() || !query
      ? this.reports()
      : this.reports().filter((row) => label(row).toLowerCase().includes(query));
  });
  protected readonly canReview = computed(() => {
    if (!this.source() || this.tickets().length || this.busy() || this.failed()) return false;
    if (this.draft().role && !this.allowRole()) return false;
    return this.reports().length
      ? !!this.selected().length && !!this.replacement()
      : !!this.draft().role;
  });

  constructor() {
    const route = inject(ActivatedRoute);
    combineLatest([route.paramMap, route.queryParamMap])
      .pipe(takeUntilDestroyed())
      .subscribe(([params, query]) => {
        this.sourceId.set(bookmark(params.get('id')));
        this.only.set(
          !query.has('only')
            ? null
            : query.getAll('only').length === 1
              ? bookmark(query.get('only'))
              : -1
        );
        this.refresh();
      });
    this.destroy.onDestroy(() => this.request?.unsubscribe());
  }

  protected authorized() {
    const user = this.auth.userData;
    return user.accountId === this.owner && !user.changeRequired && user.role === 'ADMIN';
  }

  protected guardRepeat(event: KeyboardEvent) {
    if (
      event.repeat &&
      (event.key === 'Enter' || event.key === ' ') &&
      event.target instanceof HTMLButtonElement
    )
      event.preventDefault();
  }

  private get draftKey() {
    return this.sourceId() + '/' + (this.only() ?? '');
  }

  private remember() {
    // Keep only immutable, unresolved work across navigation. A confirmation never survives.
    this.task.unresolved = [
      ...this.task.unresolved.filter((t) => t.input.sourceId !== this.sourceId()),
      ...this.tickets().filter((t) => t.status === 'UNKNOWN' || t.status === 'REGISTERED'),
    ];
    this.auth.rememberTask(
      'transfer',
      this.owner,
      this.task,
      Object.values(this.task.drafts).some(
        (d) => d.ids.length || d.all || d.role || d.replacementId !== null
      )
    );
  }

  protected edit(change: Partial<Draft>) {
    const draft = { ...this.draft(), ...change };
    this.draft.set(draft);
    this.task.drafts[this.draftKey] = draft;
    this.remember();
  }

  protected clear() {
    this.draft.set(empty);
    this.restored.set(false);
    delete this.task.drafts[this.draftKey];
    this.remember();
    this.focus('h2');
  }

  protected toggle(id: number, checked: boolean) {
    const ids = this.draft().ids;
    this.edit({ ids: checked ? [...ids, id] : ids.filter((value) => value !== id) });
  }

  protected resume() {
    if (!document.hidden && !this.busy()) this.refresh();
  }

  protected search(search: string) {
    this.edit({ search });
    this.refresh('filter');
  }

  protected refresh(mode: 'load' | 'filter' | 'focus' = 'load') {
    this.request?.unsubscribe();
    // Keep the search control and caret in place while rechecking the roster.
    if (mode !== 'filter') this.people.set([]);
    this.tickets.set([]);
    this.reviewing.set(null);
    this.ackFailed.set(false);
    this.failed.set(false);
    this.busy.set('Checking assignments and saved transfers…');
    if (!this.authorized()) return;
    this.request = forkJoin({
      roster: this.api.list(),
      receipts: this.api.outstanding(),
    }).subscribe({
      next: ({ roster, receipts }) => {
        if (!this.authorized()) return;
        if (!Array.isArray(roster?.rows) || !Array.isArray(receipts)) return this.failure();
        // A concurrent demotion can leave us with an admin receipt response but a manager roster.
        if (
          !roster.rows.length ||
          roster.rows.some(
            (row) =>
              typeof row?.email !== 'string' ||
              typeof row.eligible !== 'boolean' ||
              !Number.isSafeInteger(row.revision)
          )
        ) {
          this.failure();
          this.auth.interrupt(403);
          return;
        }
        const scoped = receipts.filter((r) => r?.input?.sourceId === this.sourceId());
        if (!scoped.every(valid) || roster.rows.some((row) => !Number.isSafeInteger(row.pending)))
          return this.failure();
        const current: Ticket[] = [...scoped];
        for (const ticket of this.task.unresolved.filter(
          (t) => t.input.sourceId === this.sourceId()
        )) {
          const receipt = scoped.find((r) => r.requestId === ticket.requestId);
          if (!receipt) current.push({ ...ticket, status: 'UNKNOWN' });
          else if (!matches(ticket, receipt)) {
            this.failure();
            return;
          }
        }
        this.people.set(roster.rows);
        this.tickets.set(current);
        this.busy.set('');
        const saved = this.task.drafts[this.draftKey];
        if (mode !== 'filter') this.restored.set(!!saved);
        this.draft.set(
          saved
            ? {
                ...saved,
                ids: saved.ids.filter((id) => this.reports().some((row) => row.id === id)),
                role: this.allowRole() ? saved.role : '',
                replacementId:
                  this.reports().length &&
                  this.candidates().some((row) => row.id === saved.replacementId)
                    ? saved.replacementId
                    : null,
              }
            : empty
        );
        if (saved) this.task.drafts[this.draftKey] = this.draft();
        this.remember();
        if (mode === 'focus') this.focus('h2');
      },
      error: () => this.failure(),
    });
  }

  private failure() {
    this.busy.set('');
    this.failed.set(true);
    this.people.set([]);
    this.tickets.set([]);
  }

  protected register() {
    if (!this.canReview() || !this.authorized()) return;
    const ticket = prepare(
      this.source()!,
      this.selected(),
      this.replacement(),
      this.all(),
      this.draft().role
    );
    this.tickets.set([ticket]);
    delete this.task.drafts[this.draftKey];
    this.remember();
    this.send(ticket, 'register');
  }

  protected review(ticket: Ticket) {
    if (
      this.busy() ||
      !this.authorized() ||
      ticket.status !== 'REGISTERED' ||
      !this.tickets().includes(ticket)
    )
      return;
    this.reviewing.set(ticket.requestId);
    this.focus('[data-request-id="' + ticket.requestId + '"] h2');
  }

  protected send(ticket: Ticket, action: Action) {
    if (this.busy() || !this.authorized() || !this.tickets().includes(ticket)) return;
    const id = ticket.requestId;
    if (action === 'execute' && (ticket.status !== 'REGISTERED' || this.reviewing() !== id)) return;
    if (action === 'retry' && !ticket.missing) return;
    this.reviewing.set(null);
    this.ackFailed.set(false);
    this.busy.set(
      {
        register: 'Preparing review…',
        retry: 'Retrying registration…',
        check: 'Checking status…',
        cancel: 'Canceling transfer…',
        execute: 'Applying transfer…',
      }[action]
    );
    const request =
      action === 'register' || action === 'retry'
        ? this.api.register(id, ticket.input)
        : this.api[action](id);
    const uncertain = (missing = false) => this.replace({ ...ticket, status: 'UNKNOWN', missing });
    this.request = request.subscribe({
      next: (receipt) => {
        if (!valid(receipt) || !matches(ticket, receipt)) {
          uncertain();
          return;
        }
        if (action === 'register' && receipt.status === 'REGISTERED') this.reviewing.set(id);
        this.replace(receipt);
      },
      error: (error) => {
        if ([401, 403, 303].includes(error.status)) return this.failure();
        uncertain(action === 'check' && error.status === 404);
      },
    });
  }

  private replace(ticket: Ticket) {
    this.busy.set('');
    this.tickets.update((list) => list.map((t) => (t.requestId === ticket.requestId ? ticket : t)));
    this.remember();
    this.focus('[data-request-id="' + ticket.requestId + '"] h2');
  }

  protected done(ticket: Ticket) {
    if (
      this.busy() ||
      !this.authorized() ||
      !this.tickets().includes(ticket) ||
      !['APPLIED', 'REJECTED'].includes(ticket.status)
    )
      return;
    this.busy.set('Closing receipt…');
    this.ackFailed.set(false);
    this.request = this.api.acknowledge(ticket.requestId).subscribe({
      next: () => {
        const { all, rows, replacementId, role } = ticket.input;
        // Outstanding receipts are shared by source, but drafts belong to one route.
        const compatible =
          this.only() === null ||
          (!all && role === null && rows.length === 1 && rows[0].id === this.only());
        if (ticket.status === 'REJECTED' && compatible && !this.task.drafts[this.draftKey]) {
          this.task.drafts[this.draftKey] = {
            ...empty,
            ids: rows.map((r) => r.id),
            all,
            replacementId,
            role: role ?? '',
          };
        }
        this.remember();
        this.refresh('focus');
      },
      error: (error) => {
        if ([401, 403, 303].includes(error.status)) return this.failure();
        this.busy.set('');
        this.ackFailed.set(true);
      },
    });
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
