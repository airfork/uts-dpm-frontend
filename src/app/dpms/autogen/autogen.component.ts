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
import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, forkJoin, Observable, of } from 'rxjs';
import { UserService } from '../../services/user.service';
import UsernameDto from '../../models/username-dto';
import { Batch, BatchCommand, BatchPerson, Submission } from '../../models/autogen';
import { AuthService } from '../../services/auth.service';
import { AutogenService } from '../../services/autogen.service';
import { ModalComponent } from '../../ui/modal/modal.component';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { compare, identity, needsRoster, Review, ReviewedRow, rowsFor } from './batch-review';
import { MatchDialogComponent } from './match-dialog.component';

const dayFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const submissionTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

interface Attempt extends Submission {
  registered?: boolean;
  cancelling?: boolean;
}
interface Draft {
  review?: Review;
  task?: Attempt;
  scroll: number;
}

@Component({
  selector: 'app-autogen',
  templateUrl: './autogen.component.html',
  styleUrl: './autogen.component.css',
  imports: [ModalComponent, MatchDialogComponent, SignedPointsPipe, NgTemplateOutlet],
  host: { '(keydown.enter)': 'guardRepeat($event)' },
})
export class AutogenComponent {
  private readonly auth = inject(AuthService);
  private readonly api = inject(AutogenService);
  private readonly users = inject(UserService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly owner = this.auth.userData.accountId;
  private readonly saved = this.auth.taskState<Draft>('autogen');
  protected readonly admin = this.auth.userData.role === 'ADMIN';
  protected readonly identity = identity;
  protected readonly task = signal<Attempt | undefined>(this.saved?.task);
  protected readonly review = signal<Review | undefined>(undefined);
  protected readonly batch = computed(() => this.review()?.batch);
  protected readonly changes = signal(new Map<string, string[]>());
  protected readonly summary = signal<string[]>([]);
  protected readonly removed = signal<string[]>([]);
  protected readonly notice = signal('');
  protected readonly failure = signal('');
  protected readonly unavailable = signal<'WhenToWork' | 'Directory' | 'Status'>('Status');
  protected readonly lostPermission = computed(() => {
    const input = this.task()?.input;
    return (
      !this.admin &&
      !!input?.choices.some((c) =>
        input.batch.rows.some((r) => r.employeeId === c.employeeId && r.person)
      )
    );
  });
  protected readonly busy = signal('');
  protected readonly confirmed = signal(false);
  protected readonly matching = signal<ReviewedRow | null>(null);
  protected readonly ready = signal(false);
  protected readonly rows = computed(() => {
    const review = this.review();
    return review ? rowsFor(review, this.changes()) : [];
  });
  protected readonly date = computed(() => {
    const day = this.batch()?.day;
    return day ? dayFormat.format(new Date(day + 'T00:00:00Z')) : '';
  });
  protected readonly submitted = computed(() => {
    const at = this.batch()?.submittedAt;
    return at ? submissionTime.format(new Date(at)) : '';
  });
  protected readonly counts = computed(() => {
    const rows = this.rows();
    const points = rows.map((r) => r.row.mapping.points);
    const excluded = this.batch()?.excluded;
    return {
      positive: points.filter((p) => p > 0).length,
      negative: points.filter((p) => p < 0).length,
      zero: points.filter((p) => p === 0).length,
      excluded: excluded ? excluded.unmapped + excluded.unpublished + excluded.nonBlock : 0,
      issues: rows.filter((r) => r.issues.length || r.needsMatch),
      resolved: rows.filter((r) => r.person && !r.needsMatch),
      changed: rows.filter((r) => r.changes.length),
    };
  });
  protected readonly canSubmit = computed(() => {
    const batch = this.batch();
    return (
      !!batch &&
      batch.state === 'PREVIEW' &&
      !!batch.rows.length &&
      !!batch.mappings.length &&
      !batch.issues.length &&
      !this.counts().issues.length &&
      !this.busy() &&
      !this.failure() &&
      !this.task()
    );
  });
  protected readonly selections = computed(() => {
    const rows = this.rows();
    return (this.review()?.choices ?? []).map((choice) => ({
      ...choice,
      from: rows.find((item) => item.row.employeeId === choice.employeeId)?.row.sourceName,
    }));
  });
  private scroll = this.saved?.scroll ?? 0;
  private rejectedDay?: string;
  private lastJump?: { items: ReviewedRow[]; index: number };

  constructor() {
    this.recover();
  }

  protected guardRepeat(event: Event) {
    if (event instanceof KeyboardEvent && event.repeat) event.preventDefault();
  }

  private remember() {
    const review = this.review();
    const task = this.task();
    const editing = review?.batch.state === 'PREVIEW';
    const dirty = editing && !!(review.choices.length || review.verify.length);
    this.auth.rememberTask(
      'autogen',
      this.owner,
      editing || task ? { review, task, scroll: this.scroll } : undefined,
      dirty && !task
    );
  }

  protected saveScroll(event: Event) {
    this.scroll = (event.target as HTMLElement).scrollTop;
    this.remember();
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  protected jump(items: ReviewedRow[]) {
    if (!items.length) return;
    const scroller = this.host.nativeElement.querySelector<HTMLElement>('.scroll');
    if (!scroller) return;
    const index = this.lastJump?.items === items ? (this.lastJump.index + 1) % items.length : 0;
    this.lastJump = { items, index };
    const row = scroller.querySelector<HTMLElement>('#shift-' + items[index].index)!;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center' });
  }

  protected recover() {
    if (this.busy()) return;
    const savedTask = this.task();
    if (savedTask) this.freeze(savedTask);
    this.unavailable.set('Status');
    this.busy.set('Checking for saved submissions…');
    this.failure.set('');
    this.api
      .outstanding()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (rows) => {
          this.busy.set('');
          const task = this.task();
          const command = task
            ? rows.find((r) => r.requestId === task.requestId)
            : (rows.find((r) => r.status === 'REGISTERED') ?? rows[0]);
          // An unacknowledged rejection can predate an in-tab correction.
          // Revalidate that draft instead of restoring an obsolete recipient.
          const draft = !task ? (this.review() ?? this.saved?.review) : undefined;
          if (command) this.receive(command, draft);
          else if (task) this.perform(task, 'check');
          else this.refresh(this.review() ?? this.saved?.review, true);
        },
        error: () => {
          this.busy.set('');
          this.failure.set('Couldn’t check for saved submissions. Check status before sending.');
        },
      });
  }

  protected refresh(previous = this.review() ?? this.saved?.review, restore = false) {
    if (this.busy() || this.task()) return;
    this.failure.set('');
    this.busy.set('Checking shifts and matches…');
    this.unavailable.set('Status');
    const roster = needsRoster(previous)
      ? this.users.getUserNames().pipe(catchError(() => of(null)))
      : of([]);
    forkJoin({ batch: this.api.current(), roster })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ({ batch, roster }) => {
          this.busy.set('');
          // Only a successful directory read can invalidate a manual match.
          if (
            roster === null &&
            batch.state === 'PREVIEW' &&
            previous?.batch.day === batch.day &&
            previous.batch.company === batch.company
          ) {
            this.unavailable.set('Directory');
            this.failure.set(
              'Your matches are still in this tab. Refresh to verify them before submitting.'
            );
            return;
          }
          this.display(batch, previous, roster ?? undefined);
          if (batch.state !== 'PREVIEW' && this.rejectedDay === batch.day) {
            this.notice.set('Another batch was submitted. Your submission was not applied.');
          }
          this.rejectedDay = undefined;
          if (restore && previous && batch.state === 'PREVIEW') {
            this.notice.set(
              'Restored your AutoGen review. Check the current shifts before submitting.'
            );
            afterNextRender(
              () => {
                const table = this.host.nativeElement.querySelector<HTMLElement>('.scroll');
                if (table) table.scrollTop = this.scroll;
              },
              { injector: this.injector }
            );
          }
        },
        error: () => {
          this.busy.set('');
          this.unavailable.set('WhenToWork');
          this.failure.set('Couldn’t check the current shifts. Refresh before submitting.');
        },
      });
  }

  protected today() {
    this.notice.set('');
    this.refresh();
  }

  private display(batch: Batch, previous?: Review, roster?: UsernameDto[]) {
    const { review, byShift, summary, removed } = compare(
      previous?.batch.state === 'PREVIEW' ? previous : undefined,
      batch,
      this.admin,
      roster
    );
    this.review.set(review);
    this.changes.set(byShift);
    this.removed.set(removed);
    this.summary.set(summary);
    this.remember();
  }

  protected choose(person: BatchPerson | null) {
    const item = this.matching();
    const review = this.review();
    if (!item || !review || this.task() || this.busy()) return;
    const { employeeId } = item.row;
    const choices = review.choices.filter((c) => c.employeeId !== employeeId);
    const verify = review.verify.filter((id) => id !== employeeId);
    if (person) {
      if (person.id !== item.row.person?.id) choices.push({ employeeId, person });
      this.notice.set('Confirmed ' + identity(person) + ' for WhenToWork #' + employeeId + '.');
    } else {
      verify.push(employeeId);
      this.notice.set(
        'Check the employee in WhenToWork or ask an admin to correct the roster. Refresh before continuing.'
      );
    }
    this.review.set({ ...review, choices, verify });
    this.matching.set(null);
    this.remember();
  }

  protected count(employeeId: string) {
    return this.rows().filter((r) => r.row.employeeId === employeeId).length;
  }

  protected submit() {
    const review = this.review();
    const task = this.task();
    if (
      !this.confirmed() ||
      this.busy() ||
      (!task && !this.canSubmit()) ||
      !review ||
      this.lostPermission() ||
      task?.cancelling
    )
      return;
    this.confirmed.set(false);
    const next = task ?? {
      requestId: crypto.randomUUID(),
      input: { batch: review.batch, choices: review.choices },
    };
    this.perform(next, task?.registered ? 'execute' : 'register');
  }

  protected perform(task: Attempt, action: 'check' | 'register' | 'execute' | 'cancel') {
    if (this.busy()) return;
    const next: Attempt = { ...task, cancelling: task.cancelling || action === 'cancel' };
    // If registration itself was interrupted, reserve the same input before
    // canceling it. Otherwise a 404 could race its delayed first delivery.
    if (action === 'cancel' && !next.registered) action = 'register';
    this.freeze(next);
    this.ready.set(false);
    this.notice.set('');
    this.failure.set('');
    this.busy.set(
      action === 'check'
        ? 'Checking status…'
        : next.cancelling
          ? 'Canceling submission…'
          : 'Submitting batch…'
    );
    const response: Observable<BatchCommand> =
      action === 'register'
        ? this.api.register(next)
        : action === 'check'
          ? this.api.check(next)
          : this.api.action(next, action);
    response.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (command) => {
        this.busy.set('');
        // Only the immediate response to explicit confirmation can continue
        // to execution. A lookup, reload or cancellation can never do so.
        if (action === 'register' && command.status === 'REGISTERED') {
          this.perform({ ...next, registered: true }, next.cancelling ? 'cancel' : 'execute');
        } else this.receive(command);
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set('');
        if (action === 'register' && error.status === 503 && !next.cancelling) {
          this.task.set(undefined);
          this.unavailable.set('WhenToWork');
          this.failure.set('Your batch is still editable. Refresh shifts before submitting.');
          this.remember();
        } else if (action === 'register' && [400, 409, 412].includes(error.status)) {
          this.task.set(undefined);
          this.remember();
          if (error.status === 409) {
            this.notice.set('Another request exists. Check its status before continuing.');
            this.recover();
          } else this.rejected(error.status === 400 ? 'INVALID' : 'STALE', task);
        } else {
          this.failure.set(
            error.status === 503
              ? 'WhenToWork unavailable. Check status before retrying.'
              : 'A missing receipt can’t confirm failure. Check status before continuing.'
          );
        }
        this.focus('#outcome');
      },
    });
  }

  private freeze(task: Attempt) {
    this.task.set(task);
    this.review.set({ ...task.input, verify: [] });
    this.changes.set(new Map());
    this.removed.set([]);
    this.summary.set([]);
    this.remember();
  }

  private receive(command: BatchCommand, draft?: Review) {
    this.failure.set('');
    if (command.status === 'REGISTERED') {
      const cancelling = this.task()?.requestId === command.requestId && this.task()?.cancelling;
      this.freeze({ ...command, registered: true, cancelling });
      this.ready.set(true);
    } else {
      this.task.set(undefined);
      if (command.status === 'APPLIED' && command.result) {
        this.notice.set('Sent for review · Reference ' + command.requestId.slice(0, 8));
        this.display(command.result);
      } else this.rejected(command.reason, command, draft);
      afterNextRender(
        () => {
          this.api
            .action(command, 'ack')
            .pipe(takeUntilDestroyed(this.destroy))
            .subscribe({
              error: () =>
                this.notice.update(
                  (message) => message + ' This result may appear again when you return.'
                ),
            });
        },
        { injector: this.injector }
      );
    }
    this.focus('#outcome');
  }

  private rejected(reason: BatchCommand['reason'], task: Submission, draft?: Review) {
    const review: Review = draft ?? { ...task.input, verify: [] };
    this.rejectedDay = reason === 'STALE' ? review.batch.day : undefined;
    if (!draft && reason === 'INVALID') {
      review.verify = review.choices.map((c) => c.employeeId);
      review.choices = [];
    }
    this.notice.set(
      reason === 'CANCELED'
        ? 'Submission canceled.'
        : reason === 'DAY_CHANGED'
          ? 'The service day changed. Your submission was not applied.'
          : reason === 'COMPLETE'
            ? 'Another batch was submitted. Your submission was not applied.'
            : reason === 'INVALID'
              ? 'Check the selected accounts. Your submission was not applied.'
              : 'The batch changed. Your submission was not applied. Review the latest shifts.'
    );
    if (draft)
      this.notice.set('An earlier submission was not applied. Check your restored matches.');
    this.review.set(review);
    this.remember();
    this.refresh(review);
  }
}
