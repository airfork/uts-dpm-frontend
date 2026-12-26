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
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { forkJoin, Observable, of, Subscription } from 'rxjs';
import { AdminAudience, AdminInput, AdminJob, AdminMessage } from '../../models/admin-job';
import { Person } from '../../models/roster';
import { AdminJobService } from '../../services/admin-job.service';
import { AuthService } from '../../services/auth.service';
import { RosterService } from '../../services/roster.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { dateLabel } from '../balance/balance';
import { bookmark, label } from '../transfer/transfer';
import {
  account,
  audiences,
  description,
  Reference,
  sameScope,
  statuses,
  titles,
  uuid,
  validDetail,
  validSummary,
} from './jobs';

const busyLabels = {
  register: 'Preparing review…',
  replay: 'Retrying registration…',
  check: 'Checking status…',
  execute: 'Applying job…',
  cancel: 'Canceling job…',
  retry: 'Requesting one retry…',
};

interface Task {
  audience: AdminAudience;
  replacements: Record<number, number>;
  pending: Record<string, Reference & { input: AdminInput }>;
}

@Component({
  selector: 'app-point-balances',
  templateUrl: './point-balances.component.html',
  styleUrl: './point-balances.component.css',
  imports: [RouterLink, SignedPointsPipe],
  host: {
    '(keydown)': 'guardRepeat($event)',
    '(window:pageshow)': '$event.persisted && resume()',
    '(document:visibilitychange)': 'visibility()',
  },
})
export class PointBalancesComponent {
  private readonly api = inject(AdminJobService);
  private readonly auth = inject(AuthService);
  private readonly roster = inject(RosterService);
  private readonly owner = this.auth.userData.accountId;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly task: Task = this.auth.taskState<Task>('adminJobs') ?? {
    audience: 'ALL',
    replacements: {},
    pending: {},
  };
  private request?: Subscription;
  private poll?: number;
  private linked = false;
  private readonly withdrawn = signal(false);
  private readonly people = signal<Person[]>([]);
  protected readonly account = account;
  protected readonly restored = signal(false);
  protected readonly titles = titles;
  protected readonly audiences = audiences;
  protected readonly statuses = statuses;
  protected readonly description = description;
  protected readonly dateLabel = dateLabel;
  protected readonly label = label;
  protected readonly busy = signal('');
  protected readonly error = signal('');
  protected readonly failed = signal(false);
  protected readonly ready = signal(false);
  protected readonly invalid = signal('');
  protected readonly jobs = signal<AdminJob[]>([]);
  protected readonly unknown = signal<Task['pending'][string][]>([]);
  protected readonly selected = signal<Reference | null>(null);
  protected readonly job = signal<AdminJob | null>(null);
  protected readonly reviewing = signal(false);
  protected readonly confirmation = signal('');
  protected readonly mismatch = signal(false);
  protected readonly missing = signal(false);
  protected readonly audience = signal(this.task.audience);
  protected readonly replacement = signal(0);
  protected readonly search = signal('');
  protected readonly profile = signal<AdminInput | null>(null);
  protected readonly reset: AdminInput = { kind: 'RESET' };
  protected readonly email = computed<AdminInput>(() => ({
    kind: 'EMAIL',
    audience: this.audience(),
  }));
  protected readonly target = computed(() =>
    this.people().find((r) => r.id === this.profile()?.targetId)
  );
  protected readonly reports = computed(() =>
    this.people().filter((r) => r.managerId === this.target()?.id && r.id !== this.target()?.id)
  );
  protected readonly candidates = computed(() =>
    this.people().filter((r) => r.eligible && r.id !== this.target()?.id)
  );
  protected readonly visible = computed(() => {
    const term = this.search().trim().toLowerCase();
    return (
      this.job()?.impact?.rows.filter((r) => (r.name + ' #' + r.id).toLowerCase().includes(term)) ??
      []
    );
  });
  protected readonly progress = computed(() => {
    const messages = this.job()?.messages ?? [];
    return Object.entries(statuses).map(([key, name]) => ({
      name,
      count: messages.filter((m) => m.status === key).length,
    }));
  });

  constructor() {
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((query) => this.open(query));
    inject(DestroyRef).onDestroy(() => this.stop());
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

  protected guardRepeat(event: KeyboardEvent) {
    if (
      event.repeat &&
      (event.key === 'Enter' || event.key === ' ') &&
      event.target instanceof HTMLButtonElement
    )
      event.preventDefault();
  }

  private stop() {
    this.request?.unsubscribe();
    window.clearTimeout(this.poll);
  }

  private open(query: ParamMap) {
    this.stop();
    this.clearReview();
    this.selected.set(null);
    this.job.set(null);
    this.ready.set(false);
    this.invalid.set('');
    this.error.set('');
    this.busy.set('');
    this.failed.set(false);
    this.profile.set(null);
    this.linked = query.has('job');
    const key = query.keys[0];
    const value = query.get(key);
    if (key) {
      if (query.keys.length !== 1 || query.getAll(key).length !== 1)
        return this.invalid.set('This link is unavailable.');
      if (key === 'job' && value && uuid.test(value))
        return this.check(this.task.pending[value] ?? { requestId: value });
      const targetId = bookmark(value);
      if (!['email', 'delete'].includes(key) || targetId < 1)
        return this.invalid.set('This link is unavailable.');
      if (key === 'delete' && targetId === this.owner)
        return this.invalid.set('You can’t delete your own account.');
      this.profile.set(
        key === 'delete'
          ? { kind: 'DELETE', targetId }
          : { kind: 'EMAIL', audience: 'INDIVIDUAL', targetId }
      );
    }
    this.load();
  }

  private clearReview() {
    this.reviewing.set(false);
    this.confirmation.set('');
    this.mismatch.set(false);
    this.search.set('');
  }

  protected visibility() {
    if (!document.hidden) this.resume();
    else {
      window.clearTimeout(this.poll);
      this.clearReview();
    }
  }

  protected resume() {
    if (!this.authorized() || this.invalid()) return;
    const selected = this.selected();
    if (selected) this.check(selected);
    else this.load();
  }

  private lost(status: number) {
    if (!this.authorized()) return true;
    if (![303, 401, 403].includes(status)) return false;
    this.withdrawn.set(true);
    this.auth.interrupt(status as 303 | 401 | 403);
    return true;
  }

  private remember() {
    this.auth.rememberTask(
      'adminJobs',
      this.owner,
      this.task,
      Object.keys(this.task.replacements).length > 0
    );
  }

  protected chooseAudience(value: string) {
    if (value === 'ALL' || value === 'PART_TIME' || value === 'FULL_TIME') {
      this.audience.set(value);
      this.task.audience = value;
      this.remember();
    }
  }

  protected chooseReplacement(value: string) {
    const id = this.target()?.id;
    if (!id) return;
    this.restored.set(false);
    const replacement =
      this.reports().length > 0 ? this.candidates().find((c) => c.id === Number(value)) : undefined;
    if (replacement) this.task.replacements[id] = replacement.id;
    else delete this.task.replacements[id];
    this.replacement.set(replacement?.id ?? 0);
    this.remember();
  }

  protected load(notice = '', focus = '') {
    if (!this.authorized()) return;
    this.stop();
    this.clearReview();
    this.selected.set(null);
    this.job.set(null);
    this.ready.set(false);
    this.failed.set(false);
    this.error.set('');
    this.busy.set('Checking recent jobs…');
    const fail = () => {
      this.busy.set('');
      this.failed.set(true);
      this.focus('[role=alert]');
    };
    this.request = forkJoin({
      jobs: this.api.list(),
      roster: this.profile() ? this.roster.list() : of({ rows: [] as Person[] }),
    }).subscribe({
      next: ({ jobs, roster }) => {
        if (!this.authorized()) return;
        if (!Array.isArray(jobs) || !jobs.every(validSummary) || !Array.isArray(roster?.rows))
          return fail();
        if (
          roster.rows.some((p) => typeof p?.eligible !== 'boolean' || typeof p.email !== 'string')
        ) {
          this.lost(403);
          return;
        }
        for (const job of jobs) {
          const saved = this.task.pending[job.requestId];
          if (
            saved &&
            (!sameScope(saved.input, job.input) ||
              saved.input.replacementId !== job.input.replacementId)
          )
            return fail();
          delete this.task.pending[job.requestId];
        }
        this.unknown.set(Object.values(this.task.pending));
        this.jobs.set(jobs);
        this.people.set(roster.rows);
        const id = this.profile()?.targetId;
        if (id && this.profile()?.kind === 'DELETE') {
          this.chooseReplacement(String(this.task.replacements[id] ?? ''));
          this.restored.set(!!this.replacement());
        }
        this.remember();
        this.busy.set('');
        this.ready.set(true);
        this.error.set(notice);
        if (notice || focus) this.focus(notice ? '[role=alert]' : focus);
      },
      error: (e) => {
        if (!this.lost(e.status)) fail();
      },
    });
  }

  protected existing(input: AdminInput) {
    return (
      this.unknown().find((t) => sameScope(t.input, input)) ??
      this.jobs().find((t) => !t.acknowledged && sameScope(t.input, input))
    );
  }

  protected register(input: AdminInput) {
    if (!this.authorized() || this.busy() || !this.ready() || this.existing(input)) return;
    if (input.targetId && this.target()?.id !== input.targetId) return;
    if (input.kind === 'DELETE' && this.reports().length) {
      if (!this.candidates().some((c) => c.id === this.replacement())) return;
      input = { ...input, replacementId: this.replacement() };
    }
    const requestId = crypto.randomUUID();
    this.send(
      { requestId, input, registration: true },
      this.api.register(requestId, input),
      'register'
    );
  }

  protected retryRegistration(ref: Reference) {
    if (this.missing() && ref === this.selected() && ref.registration && ref.input)
      this.send(ref, this.api.register(ref.requestId, ref.input), 'replay');
  }

  protected review(job: AdminJob) {
    if (!this.authorized() || this.busy() || job !== this.job() || job.status !== 'REGISTERED')
      return;
    this.reviewing.set(true);
    this.focus('#job-title');
  }

  protected execute(job: AdminJob) {
    if (!this.reviewing() || this.busy() || job !== this.job() || job.status !== 'REGISTERED')
      return;
    const { kind } = job.input;
    const confirmation = kind === 'EMAIL' ? 'SEND' : this.confirmation();
    if (
      kind !== 'EMAIL' &&
      confirmation !== (kind === 'RESET' ? 'RESET' : job.impact?.target?.email)
    ) {
      this.mismatch.set(true);
      this.focus('#confirmation');
      return;
    }
    this.send(job, this.api.execute(job.requestId, confirmation), 'execute');
  }

  protected cancel(job: AdminJob) {
    if (job === this.job() && job.status === 'REGISTERED')
      this.send(job, this.api.cancel(job.requestId), 'cancel');
  }

  protected retry(job: AdminJob, message: AdminMessage) {
    if (
      job !== this.job() ||
      job.status !== 'APPLIED' ||
      message.status !== 'FAILED' ||
      !job.messages?.includes(message)
    )
      return;
    this.send(job, this.api.retry(job.requestId, message), 'retry');
  }

  protected check(ref: Reference) {
    this.stop();
    this.busy.set('');
    this.send(ref, this.api.check(ref.requestId), 'check');
  }

  private send(ref: Reference, request: Observable<AdminJob>, action: keyof typeof busyLabels) {
    if (!this.authorized() || this.busy()) return;
    this.stop();
    const { requestId, input, registration } = ref;
    this.clearReview();
    this.missing.set(false);
    this.ready.set(false);
    this.selected.set({ requestId, input, registration });
    this.job.set(null);
    this.error.set('');
    this.busy.set(busyLabels[action]);
    if (input) {
      this.task.pending[requestId] = { requestId, input, registration };
      this.remember();
    }
    this.request = request.subscribe({
      next: (job) => {
        if (!this.authorized()) return;
        this.busy.set('');
        if (validDetail(job, ref, this.owner)) {
          this.selected.set({ requestId, input: job.input });
          this.job.set(job);
          this.reviewing.set(
            action === 'register' && !document.hidden && job.status === 'REGISTERED'
          );
          delete this.task.pending[requestId];
          if (job.input.kind === 'DELETE' && job.input.targetId)
            delete this.task.replacements[job.input.targetId];
          this.remember();
          this.schedulePoll(job);
        }
        this.focus('#job-title');
      },
      error: (e) => {
        if (this.lost(e.status)) return;
        this.busy.set('');
        if (action === 'retry' && e.status === 409) return this.check(ref);
        if (
          (action === 'register' || action === 'replay') &&
          [400, 404, 409, 422].includes(e.status)
        ) {
          delete this.task.pending[requestId];
          this.remember();
          this.load(
            e.status === 409
              ? 'Another job for this scope already exists. Open it in Recent jobs.'
              : 'The account or assignment is unavailable. Check the current details before reviewing again.'
          );
          return;
        }
        this.missing.set(action === 'check' && e.status === 404);
        this.focus('#job-title');
      },
    });
  }

  // Read progress without taking focus, changing the selected job or retrying mail.
  private schedulePoll(job: AdminJob, remaining = 3) {
    // UNCONFIRMED covers both an in-flight final handoff and a lasting timeout.
    const queued = job.messages?.some((m) => m.status === 'UNATTEMPTED');
    if (!queued && (!remaining || !job.messages?.some((m) => m.status === 'UNCONFIRMED'))) return;
    this.poll = window.setTimeout(() => {
      if (!this.authorized() || this.job() !== job || document.hidden || this.busy()) return;
      const fail = () =>
        this.error.set('Couldn’t refresh email progress. Check status for the latest result.');
      this.request = this.api.check(job.requestId).subscribe({
        next: (updated) => {
          if (!this.authorized()) return;
          if (!validDetail(updated, job, this.owner) || updated.status !== 'APPLIED') return fail();
          this.job.set(updated);
          this.schedulePoll(updated, queued ? 3 : remaining - 1);
        },
        error: (e) => {
          if (!this.lost(e.status)) fail();
        },
      });
    }, 5000);
  }

  protected back() {
    if (this.invalid() || this.linked || this.profile())
      void this.router.navigateByUrl('/users/point-balances');
    else this.load('', '#recent');
  }

  protected done(job: AdminJob) {
    if (!this.authorized() || this.busy() || job !== this.job() || job.status === 'REGISTERED')
      return;
    this.stop();
    const close = () => {
      if (this.linked || (job.input.kind === 'DELETE' && job.status === 'APPLIED')) this.back();
      else this.load('', '#review-' + job.input.kind);
    };
    if (job.acknowledged) return close();
    this.busy.set('Closing receipt…');
    this.request = this.api.acknowledge(job.requestId).subscribe({
      next: () => {
        if (this.authorized()) close();
      },
      error: (e) => {
        if (this.lost(e.status)) return;
        this.busy.set('');
        this.error.set('Couldn’t close this receipt. Try Done again.');
      },
    });
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
