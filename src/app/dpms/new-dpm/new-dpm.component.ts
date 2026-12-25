import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { interval, Observable } from 'rxjs';
import { ManualReceipt, sameInput, sameShift, Submission } from '../../models/manual';
import { AuthService } from '../../services/auth.service';
import { ManualService } from '../../services/manual.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { IdentityLookupComponent } from '../../ui/autocomplete/identity-lookup.component';
import { ButtonComponent } from '../../ui/button/button.component';
import { FormFieldComponent } from '../../ui/form-field/form-field.component';
import { NoticeComponent } from '../../ui/notice/notice.component';
import { ServiceDateComponent } from '../../ui/service-date/service-date.component';
import { displayDay } from '../../ui/service-date/service-day';
import { ManualDraft } from './manual-draft';

@Component({
  selector: 'app-new-dpm',
  templateUrl: './new-dpm.component.html',
  styleUrl: './new-dpm.component.css',
  providers: [ManualDraft],
  imports: [
    ReactiveFormsModule,
    IdentityLookupComponent,
    ButtonComponent,
    FormFieldComponent,
    NoticeComponent,
    ServiceDateComponent,
    SignedPointsPipe,
  ],
  host: {
    '(window:focus)': 'draft.advanceDay()',
    '(document:visibilitychange)': 'draft.advanceDay()',
    '(keydown.enter)': 'guardRepeat($event)',
  },
})
export class NewDpmComponent {
  private auth = inject(AuthService);
  private owner = this.auth.userData.accountId;
  private service = inject(ManualService);
  private destroyRef = inject(DestroyRef);
  private injector = inject(Injector);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly draft = inject(ManualDraft);
  readonly displayDay = displayDay;
  readonly receipts = signal<Submission[]>(this.auth.taskState<Submission[]>('entry') ?? []);
  readonly selected = signal<Submission | undefined>(undefined);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);
  readonly busy = signal('');
  readonly error = signal('');

  constructor() {
    this.draft.load();
    this.recover();
    interval(1000)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.draft.advanceDay());
  }

  guardRepeat(event: Event) {
    if (event instanceof KeyboardEvent && event.repeat) event.preventDefault();
  }

  recover() {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service
      .outstanding()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          // Missing from the outstanding list never rules out a late registration.
          const unseen = this.receipts().filter(
            (local) => !rows.some((r) => r.requestId === local.requestId)
          );
          // The service returns oldest first. Lead with the latest unresolved
          // work and never replace it with a cancelled draft from another send.
          const current = [
            ...unseen,
            ...rows.reverse().map((row) =>
              this.reconcile(
                row,
                this.receipts().find((local) => local.requestId === row.requestId)
              )
            ),
          ];
          this.receipts.set(current);
          this.remember();
          this.loading.set(false);
          if (!this.auth.draft && this.receipts().length) {
            const receipt = current.find((r) => r.status !== 'REJECTED') ?? current[0];
            if (receipt.status === 'REJECTED') this.editRejected(receipt);
            else this.selected.set(receipt);
          }
        },
        error: () => {
          this.loading.set(false);
          this.loadFailed.set(true);
          if (!this.auth.draft) this.selected.set(this.receipts()[0]);
        },
      });
  }

  // A status read can confirm the cancellation or a prior send. An
  // unresolved registration must never turn a lost cancel into a send.
  private reconcile(row: ManualReceipt, local?: Submission): Submission {
    if (!local) return row;
    if (!sameInput(local.input, row.input)) return local;
    if (local.cancelling && !['APPLIED', 'REJECTED'].includes(row.status)) return local;
    return row;
  }

  title(row: Submission) {
    switch (row.status) {
      case 'APPLIED':
        return 'Sent for review';
      case 'DUPLICATE':
        return 'Possible duplicate';
      case 'REGISTERED':
        return 'Submission ready to continue';
      case 'REJECTED':
        return 'DPM not sent';
      case 'UNCONFIRMED':
        return row.cancelling ? 'Cancellation unconfirmed' : 'Submission unconfirmed';
    }
  }

  // Only unconfirmed attempts need a private in-tab fallback. The server owns
  // all confirmed outcomes and keeps them until explicit acknowledgement.
  private remember() {
    const pending = this.receipts().filter((r) => r.status === 'UNCONFIRMED');
    this.auth.rememberTask(
      'entry',
      this.owner,
      pending.length ? pending : undefined,
      !!pending.length
    );
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  open(receipt?: Submission) {
    if (this.busy()) return;
    this.error.set('');
    this.selected.set(receipt);
    this.focus(receipt ? 'h2' : '#driver-choice:not([hidden]), #driver');
  }

  submit() {
    if (
      this.busy() ||
      this.selected() ||
      this.loading() ||
      this.draft.loading() ||
      this.draft.failed()
    )
      return;
    const submission = this.draft.freeze();
    if (!submission) {
      this.draft.form.markAllAsTouched();
      this.focus('form [aria-invalid=true]');
      return;
    }
    const match = this.receipts().find(
      (r) => r.status !== 'REJECTED' && sameShift(r.input, submission.input)
    );
    if (match) {
      this.open(match);
      return;
    }
    this.draft.reset();
    this.open(submission);
    this.send(submission, this.service.submit(submission));
  }

  retry(row: Submission) {
    if (!row.cancelling) this.send(row, this.service.submit(row));
  }

  check(row: Submission) {
    this.send(row, this.service.check(row.requestId), 'Checking status…');
  }

  continue(row: Submission) {
    this.send(row, this.service.execute(row.requestId, row.status === 'DUPLICATE'));
  }

  cancel(row: Submission) {
    this.send(row, this.service.cancel(row.requestId), 'Cancelling submission…', true);
  }

  private replace(id: string, receipt?: Submission) {
    this.receipts.update((rows) => [
      ...(receipt ? [receipt] : []),
      ...rows.filter((r) => r.requestId !== id && r.requestId !== receipt?.requestId),
    ]);
    this.remember();
  }

  private send(
    row: Submission,
    request: Observable<ManualReceipt>,
    label = 'Sending for review…',
    cancelling = row.cancelling
  ) {
    if (this.busy() || row !== this.selected()) return;
    this.busy.set(label);
    this.error.set('');
    const frozen: Submission = { ...row, status: 'UNCONFIRMED', cancelling };
    this.replace(row.requestId, frozen);
    this.selected.set(frozen);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.busy.set('');
        if (!sameShift(result.input, row.input)) {
          this.error.set('Couldn’t verify the result. Check status again.');
          return;
        }
        if (result.requestId === row.requestId) {
          const resolved = this.reconcile(result, frozen);
          if (resolved === frozen) {
            this.error.set('Couldn’t verify the result. Check status again.');
            return;
          }
        } else {
          // This response describes a competing request. Never substitute its
          // payload for our draft or execute it on the strength of this click.
          if (!this.auth.draft) this.draft.restoreFrom(row.input);
        }
        this.replace(row.requestId, result);
        if (result.status === 'REJECTED' && !this.auth.draft) this.editRejected(result);
        else this.open(result);
      },
      error: () => {
        this.busy.set('');
        this.error.set('Couldn’t verify the result. Check status again.');
        this.focus('h2');
      },
    });
  }

  rejection(row: Submission) {
    switch (row.reason) {
      case 'STALE_TYPE':
        return 'The DPM type changed. Choose a type again.';
      case 'UNAVAILABLE_RECIPIENT':
        return 'The driver is unavailable. Choose a driver again.';
      case 'CANCELLED':
        return 'Submission cancelled.';
      default:
        return 'The DPM wasn’t sent. Review the details before sending again.';
    }
  }

  editRejected(row: Submission) {
    if (this.auth.draft || this.busy()) return;
    this.selected.set(undefined);
    const typeChanged = row.reason === 'STALE_TYPE';
    this.draft.restoreFrom(
      {
        ...row.input,
        typeId: typeChanged ? null : row.input.typeId,
        recipientId: row.reason === 'UNAVAILABLE_RECIPIENT' ? null : row.input.recipientId,
      },
      () => {
        this.draft.notice.set('');
        this.focus(typeChanged ? '#type' : '#driver-choice:not([hidden]), #driver');
      }
    );
  }

  acknowledge(row: Submission) {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set('Acknowledging…');
    this.service
      .acknowledge(row.requestId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set('');
          this.replace(row.requestId);
          this.open();
        },
        error: () => {
          this.busy.set('');
          this.error.set('Couldn’t acknowledge this receipt. Try again.');
        },
      });
  }
}
