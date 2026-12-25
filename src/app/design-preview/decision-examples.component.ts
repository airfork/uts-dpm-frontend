import { Component, computed, inject, DestroyRef, signal } from '@angular/core';
import { ConfirmBoxComponent } from '../ui/confirm-box/confirm-box.component';
import { NoticeComponent } from '../ui/notice/notice.component';

const messages = {
  review: 'Sam Lee · Dec 25 · Extra shift. Suggested +2 pts, proposed +1 pt.',
  stale: 'Balance changed from +2 pts to +4 pts. Nothing was applied. Review the new balance.',
  unknown: 'Approval unconfirmed. Check the status before taking further action.',
  checking: 'Checking the approval for Sam Lee…',
  done: 'Approved · Sam Lee · Dec 25 · +1 pt applied. New balance +5 pts.',
};

@Component({
  selector: 'app-decision-examples',
  imports: [ConfirmBoxComponent, NoticeComponent],
  template: `
    <section class="stack" aria-labelledby="approval-heading">
      <h2 id="approval-heading">Approval and recovery</h2>
      <app-notice [message]="messages[state()]" [failure]="state() === 'stale'">
        <div class="group">
          <button
            type="button"
            class="action primary"
            [disabled]="state() !== 'review' && state() !== 'stale'"
            (click)="open.set(true)"
          >
            Review adjustment
          </button>
          @if (state() === 'unknown' || state() === 'checking') {
            <button
              type="button"
              class="action outline"
              [disabled]="state() === 'checking'"
              (click)="checkStatus()"
            >
              {{ state() === 'checking' ? 'Checking status…' : 'Check status' }}
            </button>
          }
        </div>
      </app-notice>
      <app-confirm-box
        [(isOpen)]="open"
        title="Approve adjusted points?"
        [message]="scope()"
        confirmText="Approve +1 pt"
        (confirmed)="state.set(state() === 'review' ? 'stale' : 'unknown')"
      />
    </section>
  `,
})
export class DecisionExamplesComponent {
  protected readonly messages = messages;
  protected readonly state = signal<keyof typeof messages>('review');
  protected readonly open = signal(false);
  protected readonly scope = computed(() => {
    const balance = this.state() === 'review' ? '+2 pts to +3 pts' : '+4 pts to +5 pts';
    return `${messages.review} Balance changes from ${balance}. Sam will see this DPM and an approval email will be queued.`;
  });

  private readonly destroyRef = inject(DestroyRef);

  protected checkStatus() {
    if (this.state() !== 'unknown') return;
    this.state.set('checking');
    const timer = setTimeout(() => this.state.set('done'), 750);
    this.destroyRef.onDestroy(() => clearTimeout(timer));
  }
}
