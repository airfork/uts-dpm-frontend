import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  NgZone,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { DecisionReceipt, ReviewQueue, ReviewRow } from '../../models/review';
import { ApprovalsService } from '../../services/approvals.service';
import { AuthService } from '../../services/auth.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { ModalComponent } from '../../ui/modal/modal.component';
import { NoticeComponent } from '../../ui/notice/notice.component';
import { DecisionTracker, Reservation, Ticket } from './decision-tracker';
import { Selection, impact, inputFor, matches, proposed, signed, unchanged } from './review-points';
import { DecisionReceiptComponent } from './decision-receipt.component';

const pageSize = 10;
const day = 86400000;

interface Edit {
  recipientId: number;
  text: string;
}

interface ReviewTask {
  search: string;
  assigned: boolean;
  older: boolean;
  page: number;
  scroll: number;
  lastId: number | null;
  edits: Record<number, Edit>;
  pending: Reservation[];
  reviewed?: {
    id: number;
    accountRevision: number;
    eventRevision: number;
    agedOut: boolean;
    changed: boolean;
  };
}

@Component({
  selector: 'app-approvals',
  templateUrl: './approvals.component.html',
  styleUrl: './approvals.component.css',
  providers: [DecisionTracker],
  imports: [DatePipe, SignedPointsPipe, ModalComponent, NoticeComponent, DecisionReceiptComponent],
  host: { '(keydown)': 'guardRepeat($event)' },
})
export class ApprovalsComponent {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApprovalsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly owner = this.auth.userData.accountId;
  private readonly saved = this.auth.taskState<ReviewTask>('review');
  private readonly zone = inject(NgZone);
  protected readonly decisions = inject(DecisionTracker);
  protected readonly isAdmin = this.auth.userData.role === 'ADMIN';
  protected readonly queue = signal<ReviewQueue | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly arrivals = signal(new Set<number>());
  protected readonly search = signal(this.saved?.search ?? '');
  protected readonly assigned = signal(this.isAdmin && !!this.saved?.assigned);
  protected readonly older = signal(!!this.saved?.older);
  protected readonly page = signal(this.saved?.page ?? 0);
  protected readonly edits = signal(this.saved?.edits ?? {});
  protected readonly selectedId = signal<number | null>(null);
  protected readonly confirmation = signal<Selection | null>(null);
  protected readonly changed = signal(false);
  protected readonly restored = signal(false);
  private readonly lastId = signal(this.saved?.lastId ?? null);
  private scroll = this.saved?.scroll ?? 0;
  private fetching?: Subscription;
  private advance?: { id: number; successors: number[] };
  private loaded = false;
  private advancingTo?: number;

  protected readonly rows = computed(() => this.queue()?.rows ?? []);
  protected readonly checkingLink = signal(false);
  protected readonly selected = computed(() =>
    this.checkingLink() ? undefined : this.rows().find((r) => r.id === this.selectedId())
  );
  protected readonly receipts = computed(() => {
    if (this.decisions.recovery() !== 'ready' || this.loading()) return [];
    return this.decisions
      .tickets()
      .filter(
        (t) =>
          t.status !== 'UNKNOWN' ||
          this.rows().some(
            (row) => row.id === t.action.eventId && row.recipientId === t.action.recipientId
          )
      );
  });
  // Key the action subtree by record. A pointer pressed on an old button must
  // not release on a live button that now targets a different event.
  protected readonly detail = computed(() => {
    const row = this.selected();
    return row ? [row] : [];
  });
  protected readonly filtering = computed(
    () => !!this.search().trim() || this.assigned() || this.older()
  );
  protected readonly olderCount = computed(
    () => this.rows().filter((r) => this.ageDays(r) >= 7).length
  );
  protected readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.rows().filter(
      (r) =>
        !this.arrivals().has(r.id) &&
        (!this.assigned() || r.assignedToMe) &&
        (!this.older() || this.ageDays(r) >= 7) &&
        [r.driver, r.distinguishingLabel, r.block, r.typeName].some((v) =>
          v?.toLowerCase().includes(query)
        )
    );
  });
  protected readonly pages = computed(() =>
    Math.max(1, Math.ceil(this.filtered().length / pageSize))
  );
  protected readonly visible = computed(() =>
    this.filtered().slice(this.page() * pageSize, (this.page() + 1) * pageSize)
  );
  protected readonly impact = impact;
  protected readonly signed = signed;
  private readonly submitted = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'America/New_York',
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const value = params.getAll('dpm').length > 1 ? '' : params.get('dpm');
      const id = value === null ? null : /^[1-9]\d*$/.test(value) ? Number(value) : -1;
      this.confirmation.set(null);
      this.changed.set(false);
      this.selectedId.set(id);
      if (id !== null) this.lastId.set(id);
      const advanced = id === this.advancingTo;
      this.advancingTo = undefined;
      // Clicks and browser Forward can point into a queue fetched before a
      // transfer. Only an automatic advance already has a fresh server read.
      if (this.loaded && id !== null && !advanced) {
        this.checkingLink.set(true);
        this.refresh();
      } else {
        this.checkingLink.set(false);
        if (this.queue()) this.locate(true);
      }
    });
    this.decisions.resolved.pipe(takeUntilDestroyed()).subscribe((result) => this.resolved(result));
    this.refresh(this.saved?.pending);
    effect(() => this.remember());
    const resize = () => {
      // The phone keyboard changes viewport height while editing. Preserve the caret.
      if (this.selected() && !(document.activeElement instanceof HTMLInputElement))
        this.locate(true);
    };
    window.addEventListener('resize', resize);
    this.zone.runOutsideAngular(() => {
      const timer = window.setInterval(() => {
        if (!document.hidden && !this.loading() && this.queue())
          this.zone.run(() => this.refresh());
      }, 60000);
      this.destroy.onDestroy(() => {
        window.clearInterval(timer);
        window.removeEventListener('resize', resize);
      });
    });
  }

  protected authorized() {
    const user = this.auth.userData;
    return (
      user.accountId === this.owner &&
      !user.changeRequired &&
      user.role === (this.isAdmin ? 'ADMIN' : 'MANAGER')
    );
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
    if (!this.queue() || this.decisions.recovery() !== 'ready') return;
    const row = this.selected();
    const state: ReviewTask = {
      reviewed: row
        ? {
            id: row.id,
            accountRevision: row.accountRevision,
            eventRevision: row.eventRevision,
            agedOut: row.agedOut,
            changed: this.changed(),
          }
        : undefined,
      search: this.search(),
      assigned: this.assigned(),
      older: this.older(),
      page: this.page(),
      scroll: this.scroll,
      lastId: this.lastId(),
      edits: this.edits(),
      pending: this.decisions.pending().map(({ requestId, action }) => ({ requestId, action })),
    };
    this.auth.rememberTask('review', this.owner, state, Object.keys(state.edits).length > 0);
  }

  protected snapshot(ticket: Ticket) {
    if (ticket.snapshot) return ticket.snapshot;
    const action = ticket.action;
    const row = this.rows().find(
      (r) => r.id === action.eventId && r.recipientId === action.recipientId
    );
    // An interrupted registration can lack a server snapshot. Never substitute
    // changed queue data for the original action after reauthentication.
    return row &&
      row.accountRevision === action.accountRevision &&
      row.eventRevision === action.eventRevision &&
      row.agedOut === action.agedOut
      ? row
      : undefined;
  }

  protected refresh(saved?: Reservation[]) {
    this.fetching?.unsubscribe();
    this.decisions.recover(saved);
    this.loading.set(true);
    this.fetching = this.api
      .queue()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (queue) => {
          this.loading.set(false);
          if (!Array.isArray(queue?.rows) || !Number.isFinite(Date.parse(queue.now))) {
            this.failure();
            return;
          }
          this.update(queue);
        },
        error: () => this.failure(),
      });
  }

  private failure() {
    this.loading.set(false);
    this.failed.set(true);
    this.confirmation.set(null);
    this.queue.set(null);
  }

  private update(queue: ReviewQueue) {
    const first = !this.loaded;
    const previous = this.selected();
    const checkedLink = this.checkingLink();
    this.checkingLink.set(false);
    const current = queue.rows.find((r) => r.id === this.selectedId());
    const previousIds = new Set(this.rows().map((r) => r.id));
    const staged = new Set(
      queue.rows.filter((r) => !previousIds.has(r.id) || this.arrivals().has(r.id)).map((r) => r.id)
    );
    if (current) staged.delete(current.id);
    this.arrivals.set(this.queue() ? staged : new Set());
    this.loaded = true;
    this.failed.set(false);
    this.queue.set(queue);
    const edits: Record<number, Edit> = {};
    for (const row of queue.rows) {
      const edit = this.edits()[row.id];
      if (edit?.recipientId === row.recipientId) edits[row.id] = edit;
    }
    this.edits.set(edits);
    if (first && this.saved && (this.filtering() || Object.keys(edits).length || this.page()))
      this.restored.set(true);
    const reviewed = first ? this.saved?.reviewed : undefined;
    const revised =
      current &&
      reviewed?.id === current.id &&
      (reviewed.changed ||
        reviewed.accountRevision !== current.accountRevision ||
        reviewed.eventRevision !== current.eventRevision ||
        reviewed.agedOut !== current.agedOut);
    if (!current || revised || (previous && !matches(previous, current))) {
      this.confirmation.set(null);
      this.changed.set(!!current);
    }
    // A background result must never redirect a different active decision.
    const advance = this.advance;
    this.advance = undefined;
    if (advance && this.selectedId() === advance.id) {
      const remaining = this.filtered();
      const next =
        advance.successors.find((id) => remaining.some((row) => row.id === id)) ??
        remaining[0]?.id ??
        null;
      this.advancingTo = next ?? undefined;
      this.navigate(next, true);
      return;
    }
    this.locate(first || checkedLink || !!previous !== !!current);
  }

  private resolved(receipt: DecisionReceipt) {
    const id = receipt.action.eventId;
    if (receipt.status === 'APPLIED') {
      this.undo(id);
      if (this.selectedId() === id) {
        const order = this.filtered().map((row) => row.id);
        this.advance = { id, successors: order.slice(order.indexOf(id) + 1) };
      }
    } else if (this.selectedId() === id) this.changed.set(true);
    this.refresh();
  }

  private locate(focus: boolean) {
    const row = this.selected();
    if (row) {
      if (this.arrivals().has(row.id)) this.showArrivals();
      if (!this.filtered().includes(row)) this.resetFilters();
      this.page.set(Math.floor(this.filtered().indexOf(row) / pageSize));
    } else this.page.set(Math.min(this.page(), this.pages() - 1));
    if (!focus || this.confirmation()) return;
    const id = this.selectedId();
    if (id !== null) this.focus('#review-heading');
    else if (this.lastId()) this.focus('[data-dpm-id="' + this.lastId() + '"]', true);
  }

  private focus(selector: string, restoreScroll = false) {
    afterNextRender(
      () => {
        if (this.destroy.destroyed || this.confirmation()) return;
        const element = this.host.nativeElement.querySelector<HTMLElement>(selector);
        if (!element) return;
        if (restoreScroll) window.scrollTo({ top: this.scroll, behavior: 'instant' });
        element.focus({ preventScroll: true });
        if (selector === '#review-heading') {
          const detail = this.host.nativeElement.querySelector<HTMLElement>('.review');
          const row = this.host.nativeElement.querySelector<HTMLElement>(
            '.queue-row[aria-expanded="true"]'
          );
          detail?.scrollTo({ top: 0 });
          if (row?.offsetHeight) row.scrollIntoView({ block: 'nearest' });
          else element.scrollIntoView({ block: 'start' });
        } else element.scrollIntoView({ block: 'nearest' });
        if (element instanceof HTMLInputElement) element.select();
      },
      { injector: this.injector }
    );
  }

  protected navigate(id: number | null, replace = false) {
    if (this.confirmation()) return;
    if (id !== null && this.selectedId() === null) this.scroll = window.scrollY;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { dpm: id },
      replaceUrl: replace || this.selectedId() !== null,
    });
  }

  protected filter() {
    this.arrivals.set(new Set());
    this.changePage(0);
  }

  private resetFilters() {
    this.assigned.set(false);
    this.older.set(false);
    this.search.set('');
  }

  protected clear() {
    this.resetFilters();
    this.filter();
    this.focus('#review-search');
  }

  protected changePage(page: number) {
    this.lastId.set(null);
    this.page.set(page);
    if (this.selectedId() !== null) this.navigate(null, true);
  }

  protected showArrivals() {
    this.arrivals.set(new Set());
    if (this.selected()) this.locate(false);
  }

  private ageDays(row: ReviewRow) {
    return Math.floor((Date.parse(this.queue()!.now) - Date.parse(row.createdAt)) / day);
  }

  protected age(row: ReviewRow) {
    const days = this.ageDays(row);
    if (days > 0) return days + ' day' + (days === 1 ? '' : 's') + ' ago';
    const minutes = Math.floor((Date.parse(this.queue()!.now) - Date.parse(row.createdAt)) / 60000);
    return minutes >= 60
      ? Math.floor(minutes / 60) + ' hr ago'
      : minutes > 0
        ? minutes + ' min ago'
        : 'Just now';
  }

  protected entered(row: ReviewRow) {
    return this.submitted.format(new Date(row.createdAt)).replace(/(\d\d):(\d\d)/, '$1$2') + ' ET';
  }

  protected source(row: ReviewRow) {
    return row.source?.toLowerCase() === 'autogen'
      ? 'AutoGen'
      : row.source?.toLowerCase() === 'manual'
        ? 'Manual'
        : row.source;
  }

  protected edit(row: ReviewRow, text = String(row.points)) {
    this.edits.update((edits) => ({ ...edits, [row.id]: { text, recipientId: row.recipientId } }));
  }

  protected beginEdit(row: ReviewRow) {
    this.edit(row);
    this.focus('#review-points');
  }

  protected undo(id: number) {
    const edits = { ...this.edits() };
    delete edits[id];
    this.edits.set(edits);
  }

  protected amount(row: ReviewRow) {
    return proposed(row, this.edits()[row.id]?.text);
  }

  protected disabled(row: ReviewRow) {
    return (
      !this.authorized() ||
      this.loading() ||
      this.changed() ||
      this.decisions.recovery() !== 'ready' ||
      impact(row, row.points) === null ||
      !!this.decisions.lock(row.id)
    );
  }

  protected decide(event: MouseEvent, row: ReviewRow, decision: Selection['decision']) {
    const amount = this.amount(row);
    if (
      event.detail > 1 ||
      this.disabled(row) ||
      this.confirmation() ||
      (decision === 'APPROVE' && amount === null)
    )
      return;
    const selection = {
      row,
      decision,
      amount,
      edited: !!this.edits()[row.id] && row.points !== amount,
    };
    if (decision === 'DENY' || !unchanged(row, amount)) this.confirmation.set(selection);
    else this.commit(selection);
  }

  protected canCommit(selection: Selection | null, row = this.selected()): row is ReviewRow {
    return !!selection && !!row && !this.disabled(row) && matches(selection.row, row);
  }

  protected commit(selection: Selection | null) {
    const row = this.selected();
    if (!selection || !this.canCommit(selection, row)) return;
    this.confirmation.set(null);
    this.decisions.start(row, inputFor(selection));
    this.remember();
  }
}
