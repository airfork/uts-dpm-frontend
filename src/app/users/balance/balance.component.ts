import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  OnChanges,
  output,
  signal,
  SimpleChanges,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { BalanceChange, BalanceInput, BalanceReceipt } from '../../models/balance';
import GetUserDetailDto from '../../models/get-user-detail-dto';
import { AuthService } from '../../services/auth.service';
import { BalanceService } from '../../services/balance.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { dateLabel, Draft, labels, parseDelta, Ticket, valid } from './balance';

interface BalanceTask {
  drafts: Record<number, Draft>;
  pending: Record<number, Ticket>;
}

type Action = 'register' | 'retry' | 'execute' | 'check' | 'cancel';

@Component({
  selector: 'app-balance',
  templateUrl: './balance.component.html',
  styleUrl: './balance.component.css',
  imports: [SignedPointsPipe],
  host: {
    '(keydown)': 'guardRepeat($event)',
    '(document:visibilitychange)': 'resume()',
    '(window:pageshow)': '$event.persisted && resume()',
  },
})
export class BalanceComponent implements OnChanges {
  readonly personId = input.required<number>();
  readonly profile = input.required<GetUserDetailDto>();
  readonly info = input.required<boolean>();
  readonly context = input.required<string>();
  readonly outdated = input(false);
  readonly receiptOpen = computed(() => !!this.ticket());
  readonly accessLost = output<void>();
  readonly changed = output<void>();

  private readonly api = inject(BalanceService);
  private readonly auth = inject(AuthService);
  private readonly owner = this.auth.userData.accountId;
  private readonly task = this.auth.taskState<BalanceTask>('balance') ?? {
    drafts: {},
    pending: {},
  };
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private request?: Subscription;
  private scope = 0;
  protected readonly busy = signal('');
  protected readonly error = signal('');
  protected readonly failed = signal(false);
  protected readonly withdrawn = signal(false);
  protected readonly reviewing = signal(false);
  protected readonly ticket = signal<Ticket | null>(null);
  protected readonly history = signal<BalanceChange[]>([]);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly restored = signal(false);
  protected readonly labels = labels;
  protected readonly dateLabel = dateLabel;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }

  ngOnChanges(changes: SimpleChanges) {
    this.dropConfirmation();
    if (changes['personId']) {
      this.request?.unsubscribe();
      this.withdrawn.set(false);
      this.history.set([]);
      this.ticket.set(null);
      this.draft.set(this.task.drafts[this.personId()] ?? null);
      this.restored.set(!!this.draft());
      this.load();
    }
  }

  protected authorized() {
    const user = this.auth.userData;
    return (
      !this.withdrawn() &&
      user.accountId === this.owner &&
      user.role === 'ADMIN' &&
      !user.changeRequired
    );
  }

  private dropConfirmation() {
    this.scope++;
    this.reviewing.set(false);
  }

  protected resume() {
    this.dropConfirmation();
    if (!document.hidden && !this.busy()) this.load();
  }

  protected guardRepeat(event: KeyboardEvent) {
    if (
      event.repeat &&
      (event.key === 'Enter' || event.key === ' ') &&
      event.target instanceof HTMLButtonElement
    )
      event.preventDefault();
  }

  private remember() {
    const id = this.personId(),
      draft = this.draft(),
      ticket = this.ticket();
    if (draft && (draft.points || draft.reason)) this.task.drafts[id] = draft;
    else delete this.task.drafts[id];
    if (ticket && ticket.status !== 'REJECTED' && ticket.status !== 'APPLIED')
      this.task.pending[id] = ticket;
    else delete this.task.pending[id];
    this.auth.rememberTask(
      'balance',
      this.owner,
      this.task,
      !!Object.keys(this.task.drafts).length
    );
  }

  private lost(status: number, recipientRequest = false) {
    if (
      this.authorized() &&
      ![401, 403, 303].includes(status) &&
      !(recipientRequest && status === 404)
    )
      return false;
    this.withdrawn.set(true);
    this.accessLost.emit();
    return true;
  }

  protected load(returnTo?: BalanceInput) {
    if (!this.authorized()) return;
    this.dropConfirmation();
    this.failed.set(false);
    this.error.set('');
    this.busy.set('Checking balance history…');
    const id = this.personId();
    const fail = () => {
      this.busy.set('');
      this.failed.set(true);
    };
    this.request = this.api.state(id).subscribe({
      next: (state) => {
        if (!this.authorized()) return;
        if (
          !Array.isArray(state?.changes) ||
          !Array.isArray(state.outstanding) ||
          state.outstanding.length > 1
        )
          return fail();
        const saved = state.outstanding[0];
        const local = this.task.pending[id];
        if (
          state.outstanding.length &&
          !valid(saved, id, local?.requestId === saved?.requestId ? local : undefined)
        )
          return fail();
        this.history.set(state.changes);
        // Recover through the same path as a live reply. A terminal result may
        // have been committed in a different tab after the profile loaded.
        if (saved) return this.replace(saved);
        if (local)
          return this.replace({
            ...local,
            status: 'UNKNOWN',
            registration: local.status === 'UNKNOWN' && local.registration,
          });
        this.ticket.set(null);
        this.busy.set('');
        this.remember();
        if (returnTo) this.returnFocus(returnTo);
      },
      error: (e) => {
        if (!this.lost(e.status, true)) fail();
      },
    });
  }

  protected edit(draft: Draft | null) {
    this.error.set('');
    this.draft.set(draft);
    this.restored.set(false);
    this.remember();
  }

  protected toggleAdjustment() {
    const opening = !this.draft();
    this.edit(opening ? { points: '', reason: '' } : null);
    this.focus(opening ? 'input' : this.outdated() ? '#balance-title' : '#adjust-balance');
  }

  protected adjust(draft: Draft) {
    const delta = parseDelta(draft.points);
    const reason = draft.reason.trim();
    if (delta === null || !reason || reason.length > 240) {
      this.error.set(
        delta === null
          ? 'Enter a nonzero whole number from −65535 to +65535.'
          : 'Enter a reason of 1 to 240 characters.'
      );
      this.focus(delta === null ? 'input' : 'textarea');
      return;
    }
    this.start({
      kind: 'ADJUST',
      recipientId: this.personId(),
      accountRevision: this.profile().revision,
      delta,
      reason,
    });
  }

  protected employment() {
    this.start({
      kind: this.profile().fullTime ? 'PART_TIME' : 'FULL_TIME',
      recipientId: this.personId(),
      accountRevision: this.profile().revision,
    });
  }

  reverse(input: BalanceInput) {
    if (input.kind === 'REVERSE' && !this.info()) this.start({ ...input });
  }

  private start(input: BalanceInput) {
    if (!this.authorized() || input.recipientId !== this.personId() || this.outdated()) return;
    if (this.busy() || this.failed() || this.ticket()) {
      this.focus('h2, [role="alert"], [role="status"]');
      return;
    }
    const ticket: Ticket = {
      requestId: crypto.randomUUID(),
      input,
      status: 'UNKNOWN',
      registration: true,
    };
    this.ticket.set(ticket);
    if (input.kind === 'ADJUST') this.edit(null);
    this.send(ticket, 'register');
  }

  protected review(ticket: Ticket) {
    if (
      this.busy() ||
      ticket !== this.ticket() ||
      ticket.status !== 'REGISTERED' ||
      !this.authorized()
    )
      return;
    this.reviewing.set(true);
    this.focus('h2');
  }

  protected send(ticket: Ticket, action: Action) {
    if (this.busy() || ticket !== this.ticket() || !this.authorized()) return;
    if (action === 'execute' && (!this.reviewing() || ticket.status !== 'REGISTERED')) return;
    if (
      action === 'retry' &&
      (ticket.status !== 'UNKNOWN' || !ticket.registration || !ticket.missing)
    )
      return;
    const { requestId, input } = ticket;
    const scope = this.scope;
    this.reviewing.set(false);
    this.error.set('');
    this.busy.set(
      {
        register: 'Preparing review…',
        retry: 'Retrying registration…',
        execute: 'Applying change…',
        cancel: 'Canceling change…',
        check: 'Checking status…',
      }[action]
    );
    this.remember();
    const registration = ticket.status === 'UNKNOWN' && ticket.registration;
    const uncertain = (missing = false) =>
      this.replace({
        requestId,
        input,
        preview: ticket.preview,
        status: 'UNKNOWN',
        registration,
        missing,
      });
    const request =
      action === 'register' || action === 'retry'
        ? this.api.register(requestId, input)
        : this.api[action](requestId);
    this.request = request.subscribe({
      next: (receipt) => {
        if (!this.authorized()) return;
        if (!valid(receipt, this.personId(), ticket)) return uncertain();
        this.reviewing.set(
          action === 'register' && scope === this.scope && receipt.status === 'REGISTERED'
        );
        this.replace(receipt);
      },
      error: (e) => {
        if (this.lost(e.status, action === 'register' || action === 'retry')) return;
        if (e.status === 400 && action === 'register' && input.kind === 'ADJUST') {
          this.busy.set('');
          this.ticket.set(null);
          this.restoreDraft(input);
          this.error.set('Check the points and reason before reviewing again.');
          this.focus('textarea');
          return;
        }
        if (e.status === 409) {
          if (input.kind === 'ADJUST') this.restoreDraft(input);
          this.ticket.set(null);
          this.remember();
          this.load(input);
          return;
        }
        uncertain(action === 'check' && e.status === 404 && registration);
      },
    });
  }

  private restoreDraft(input: BalanceInput) {
    if (!this.draft() && input.kind === 'ADJUST' && input.delta && input.reason) {
      this.edit({ points: String(input.delta), reason: input.reason });
      this.restored.set(true);
    }
  }

  private replace(ticket: Ticket) {
    this.busy.set('');
    this.ticket.set(ticket);
    this.remember();
    if (
      ticket.status === 'APPLIED' ||
      (ticket.status === 'REJECTED' && ticket.rejection !== 'CANCELED')
    )
      this.changed.emit();
    this.focus('h2');
  }

  protected done(ticket: BalanceReceipt) {
    if (
      !this.authorized() ||
      this.busy() ||
      ticket !== this.ticket() ||
      ticket.status === 'REGISTERED'
    )
      return;
    this.busy.set('Closing receipt…');
    this.error.set('');
    this.request = this.api.acknowledge(ticket.requestId).subscribe({
      next: () => {
        if (!this.authorized()) return;
        if (ticket.status === 'REJECTED' && ticket.rejection !== 'CANCELED')
          this.restoreDraft(ticket.input);
        this.ticket.set(null);
        this.remember();
        this.load(ticket.input);
      },
      error: (e) => {
        if (this.lost(e.status)) return;
        this.busy.set('');
        this.error.set('Couldn’t close the receipt. Try Done again.');
      },
    });
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  private returnFocus(input: BalanceInput) {
    if (this.info()) {
      this.focus(
        this.draft()
          ? 'input'
          : this.outdated()
            ? '#balance-title'
            : input.kind === 'ADJUST'
              ? '#adjust-balance'
              : '#change-employment'
      );
      return;
    }
    afterNextRender(
      () => {
        const row =
          this.context().startsWith('dpms:') &&
          !!input.eventId &&
          document.querySelector<HTMLElement>(
            '#history [aria-expanded="true"][aria-controls$="-' + input.eventId + '"]'
          );
        (row || document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]'))?.focus();
      },
      { injector: this.injector }
    );
  }
}
