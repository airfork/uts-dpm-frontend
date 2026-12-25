import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, Subscription } from 'rxjs';
import { DecisionReceipt, ReviewRow } from '../../models/review';
import { ApprovalsService } from '../../services/approvals.service';

export type Reservation = Pick<DecisionReceipt, 'requestId' | 'action'>;

export interface Ticket extends Omit<DecisionReceipt, 'status'> {
  status: DecisionReceipt['status'] | 'UNKNOWN';
  busy?: string;
  error?: string;
  registrationMissing?: boolean;
  reviewOriginal?: boolean;
}

// One entry per logical decision. Scope the tracker to the page so navigation
// cancels subscriptions. The server owns receipts across reloads and sessions.
@Injectable()
export class DecisionTracker {
  private readonly api = inject(ApprovalsService);
  private readonly destroy = inject(DestroyRef);
  readonly resolved = new Subject<DecisionReceipt>();
  readonly tickets = signal<Ticket[]>([]);
  readonly recovery = signal<'loading' | 'failed' | 'ready'>('loading');

  private refreshing?: Subscription;

  recover(saved: Reservation[] = []) {
    this.refreshing?.unsubscribe();
    if (saved.length) this.tickets.set(saved.map((item) => ({ ...item, status: 'UNKNOWN' })));
    this.recovery.set('loading');
    // A concurrent send or acknowledgement must finish on its own terms.
    // Never resurrect it from an earlier GET that happened to finish later.
    const busy = new Set(
      this.tickets()
        .filter((t) => t.busy)
        .map((t) => t.requestId)
    );
    this.refreshing = this.api
      .outstanding()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (receipts) => {
          if (!Array.isArray(receipts)) {
            this.recovery.set('failed');
            return;
          }
          const authorized = new Set(receipts.map((r) => r.requestId));
          const live = this.tickets().filter(
            (t) => busy.has(t.requestId) && authorized.has(t.requestId)
          );
          const confirmed = receipts.filter((r) => !busy.has(r.requestId));
          // Absence is inconclusive. Keep unresolved keys and immutable inputs,
          // never their old snapshots or a previous review of a recovered action.
          const missing = this.pending().filter((t) => !authorized.has(t.requestId));
          this.tickets.set([
            ...live,
            ...missing.map(({ requestId, action, busy }) => ({
              busy,
              requestId,
              action,
              status: 'UNKNOWN' as const,
            })),
            ...confirmed.map((r) => ({ ...r, reviewOriginal: r.status === 'REGISTERED' })),
          ]);
          this.recovery.set('ready');
        },
        error: () => this.recovery.set('failed'),
      });
  }

  pending() {
    return this.tickets().filter((t) => t.status === 'UNKNOWN' || t.status === 'REGISTERED');
  }

  lock(id: number) {
    return this.pending().find((t) => t.action.eventId === id);
  }

  start(row: ReviewRow, action: DecisionReceipt['action']) {
    if (this.lock(row.id) || this.recovery() !== 'ready') return;
    const requestId = crypto.randomUUID();
    const ticket: Ticket = { requestId, action, status: 'UNKNOWN', snapshot: row };
    this.tickets.update((list) => [ticket, ...list]);
    this.send(ticket, this.api.submit(requestId, action), 'Sending decision…');
  }

  check(ticket: Ticket) {
    this.send(ticket, this.api.check(ticket.requestId, ticket.action), 'Checking status…', true);
  }

  reviewed(ticket: Ticket) {
    if (!ticket.busy && this.tickets().includes(ticket))
      this.replace({ ...ticket, reviewOriginal: false });
  }

  retry(ticket: Ticket) {
    if (ticket.reviewOriginal) return;
    if (ticket.registrationMissing)
      this.send(ticket, this.api.submit(ticket.requestId, ticket.action), 'Sending decision…');
    else if (ticket.status === 'REGISTERED')
      this.send(ticket, this.api.execute(ticket.requestId, ticket.action), 'Sending decision…');
  }

  private send(
    ticket: Ticket,
    request: Observable<DecisionReceipt>,
    busy: string,
    checking = false
  ) {
    if (ticket.busy || !this.pending().includes(ticket)) return;
    this.replace({ ...ticket, busy, error: undefined });
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (receipt) => {
        if (receipt.requestId !== ticket.requestId) {
          // The server explicitly mapped our key to the winner. A different
          // request just happening to be absent from outstanding is insufficient.
          this.tickets.update((list) => {
            const original = list.find((t) => t.requestId === receipt.requestId);
            const rest = list.filter(
              (t) => t.requestId !== ticket.requestId && t.requestId !== receipt.requestId
            );
            if (original?.busy || original?.status === 'APPLIED' || original?.status === 'REJECTED')
              return [original, ...rest];
            return [{ ...receipt, reviewOriginal: receipt.status === 'REGISTERED' }, ...rest];
          });
          if (receipt.status !== 'REGISTERED') this.resolved.next(receipt);
          return;
        }
        this.replace({
          ...receipt,
          snapshot: receipt.snapshot ?? ticket.snapshot,
          reviewOriginal: ticket.reviewOriginal,
        });
        if (receipt.status !== 'REGISTERED') this.resolved.next(receipt);
      },
      error: (error) =>
        this.replace({
          ...ticket,
          status: 'UNKNOWN',
          registrationMissing: checking && error.status === 404,
          error:
            'The result is uncertain. Check again or give the request reference to an administrator.',
        }),
    });
  }

  acknowledge(ticket: Ticket) {
    if (
      ticket.busy ||
      !this.tickets().includes(ticket) ||
      !['APPLIED', 'REJECTED'].includes(ticket.status)
    )
      return;
    this.replace({ ...ticket, busy: 'Acknowledging…' });
    this.api
      .acknowledge(ticket.requestId)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () =>
          this.tickets.update((list) => list.filter((t) => t.requestId !== ticket.requestId)),
        error: () => this.replace({ ...ticket, error: 'Could not acknowledge. Try again.' }),
      });
  }

  private replace(ticket: Ticket) {
    this.tickets.update((list) => list.map((t) => (t.requestId === ticket.requestId ? ticket : t)));
  }
}
