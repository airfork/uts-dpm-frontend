import { Component, inject, input } from '@angular/core';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { ReviewSnapshot } from '../../models/review';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { DecisionTracker, Ticket } from './decision-tracker';
import { impact, signed } from './review-points';

@Component({
  selector: 'app-decision-receipt',
  imports: [DatePipe, TitleCasePipe, SignedPointsPipe],
  template: `
    @let t = ticket();
    @let denial = t.action.decision === 'DENY';
    @let pending = t.status === 'UNKNOWN' || t.status === 'REGISTERED';
    <article data-testid="decision-receipt" class="notice">
      <div>
        <p>
          <strong>
            @if (t.busy) {
              {{ t.busy }}
            } @else if (pending) {
              Unconfirmed {{ denial ? 'denial' : 'approval' }}
            } @else if (t.status === 'REJECTED') {
              Decision not applied
              @if (t.outcome) {
                · {{ t.outcome | titlecase }}
              }
            } @else {
              {{ denial ? 'Denied' : 'Approved' }}
            }
          </strong>
          @if (snapshot(); as event) {
            · {{ event.driver }} {{ event.distinguishingLabel }} · {{ event.typeName }} ·
            {{ event.date | date: 'MMM d, y' }} · Block {{ event.block }}
          }
          · DPM #{{ t.action.eventId }}
        </p>
        @if (pending) {
          @if (snapshot(); as event) {
            <p>
              Suggested {{ event.suggestion | signedPoints }} · Stored
              {{ event.points | signedPoints }}
              @if (!denial) {
                · Proposed {{ t.action.proposedPoints ?? event.points | signedPoints }}
              }
              @if (denial) {
                · Balance stays at {{ event.balance | signedPoints }}. No driver email.
              } @else {
                · Balance after approval {{ signed(event.balance) }} →
                {{ impact(event, t.action.proposedPoints ?? event.points) | signedPoints }}
                @if (t.action.agedOut) {
                  · This DPM predates recent history. Email will link to the balance.
                }
              }
            </p>
          }
          <p class="muted">Request {{ t.requestId }}</p>
          @if (!snapshot()) {
            <p>
              The original details are unavailable. Check status or give the request reference to an
              administrator.
            </p>
          } @else if (t.reviewOriginal) {
            <p>Review the original registered decision before sending it.</p>
          } @else if ((t.status === 'REGISTERED' || t.registrationMissing) && !t.busy) {
            <p>Retry sends only this original decision.</p>
          }
        } @else if (t.status === 'REJECTED') {
          @if (t.outcome) {
            <p>
              Recorded amount {{ t.finalPoints | signedPoints }}. This DPM is no longer pending.
            </p>
          } @else if (t.reason === 'IMPACT_UNAVAILABLE') {
            <p>Balance impact unavailable. Retry after the balance and amount are available.</p>
          } @else {
            <p>The record or balance changed. Review the latest details before deciding again.</p>
          }
        } @else {
          <p>
            Applied {{ (denial ? 0 : t.finalPoints) | signedPoints }} · Balance after decision
            {{ t.balanceAfter | signedPoints }}
          </p>
        }
        @if (t.error) {
          <p class="error" role="alert">{{ t.error }}</p>
        }
      </div>
      @if (pending) {
        <button
          type="button"
          class="action outline"
          [disabled]="!!t.busy"
          (click)="tracker.check(t)"
        >
          Check status
        </button>
        @if (snapshot() && t.reviewOriginal) {
          <button
            type="button"
            class="action outline"
            [disabled]="!!t.busy"
            (click)="tracker.reviewed(t)"
          >
            Review original decision
          </button>
        } @else if (snapshot() && (t.status === 'REGISTERED' || t.registrationMissing)) {
          <button
            type="button"
            class="action outline"
            [disabled]="!!t.busy"
            (click)="$event.detail <= 1 && tracker.retry(t)"
          >
            Retry decision
          </button>
        }
      } @else {
        <button type="button" class="action" [disabled]="!!t.busy" (click)="tracker.acknowledge(t)">
          Acknowledge
        </button>
      }
    </article>
  `,
  styles: `
    article {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    article > div {
      flex: 1 1 18rem;
      min-width: 0;
    }
  `,
})
export class DecisionReceiptComponent {
  readonly ticket = input.required<Ticket>();
  readonly snapshot = input<ReviewSnapshot | null>();
  protected readonly tracker = inject(DecisionTracker);
  protected readonly impact = impact;
  protected readonly signed = signed;
}
