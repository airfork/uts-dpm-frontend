import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { ReportBasis, ReportFilter, ReportPreview, ReportRange } from '../../models/report';
import { AuthService } from '../../services/auth.service';
import { DatagenService } from '../../services/datagen.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { access } from '../../ui/navbar/navigation';
import { NoticeComponent } from '../../ui/notice/notice.component';
import { ServiceDateComponent } from '../../ui/service-date/service-date.component';
import { displayDay, parseDay } from '../../ui/service-date/service-day';

interface Selection {
  report: ReportFilter['report'];
  basis: ReportBasis;
  range: ReportRange;
  from: string;
  to: string;
}

const easternTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

function dateError({ report, range, from, to }: Selection) {
  if (report === 'USERS' || range !== 'CUSTOM') return null;
  if (!from && !to)
    return { field: 'from', message: 'Enter at least one date or select All dates.' };
  const start = parseDay(from);
  const end = parseDay(to);
  if (from && !start)
    return {
      field: 'from',
      message: 'Finish the From date or clear it to include earlier records.',
    };
  if (to && !end)
    return {
      field: 'to',
      message: 'Finish the Through date or clear it to include later records.',
    };
  if (start && end && start > end)
    return { field: 'from', message: 'From must be on or before Through.' };
  return null;
}

function filterFor({ report, basis, range, from, to }: Selection): ReportFilter {
  if (report === 'USERS') return { report };
  const filter: ReportFilter = { report, basis, range };
  if (range === 'CUSTOM') {
    const start = parseDay(from);
    const end = parseDay(to);
    if (start) filter.from = start;
    if (end) filter.to = end;
  }
  return filter;
}

function matches(a: ReportFilter, b: ReportFilter) {
  if (a.report === 'USERS' || b.report === 'USERS') return a.report === b.report;
  return a.basis === b.basis && a.range === b.range && a.from === b.from && a.to === b.to;
}

@Component({
  selector: 'app-datagen',
  templateUrl: './datagen.component.html',
  styleUrl: './datagen.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ServiceDateComponent, SignedPointsPipe, NoticeComponent],
})
export class DatagenComponent {
  private readonly auth = inject(AuthService);
  private readonly reports = inject(DatagenService);
  private readonly owner = this.auth.userData.accountId;
  private readonly generation = this.auth.generation;
  private readonly from = viewChild<ServiceDateComponent>('start');
  private readonly through = viewChild<ServiceDateComponent>('end');
  private readonly preset = viewChild<ElementRef<HTMLSelectElement>>('preset');
  private readonly basis = viewChild<ElementRef<HTMLSelectElement>>('basis');
  private request?: Subscription;
  private deadline = 0;
  private readonly saved = this.auth.taskState<Selection>('exports');
  protected readonly restored = signal(!!this.saved);
  protected readonly settings = signal<Selection>(
    this.saved ?? {
      report: 'DPMS',
      basis: 'CREATED',
      range: 'LAST_30',
      from: '',
      to: '',
    }
  );
  protected readonly dpms = computed(() => this.settings().report === 'DPMS');
  protected readonly issue = computed(() => dateError(this.settings()));
  protected readonly preview = signal<ReportPreview | null>(null);
  protected readonly busy = signal<'preview' | 'download' | null>(null);
  protected readonly failure = signal('');
  protected readonly message = signal('');
  protected readonly day = displayDay;
  protected readonly snapshot = computed(() => {
    const row = this.preview();
    return row ? 'As of ' + easternTime.format(new Date(row.asOf)) + ' Eastern' : '';
  });
  protected readonly range = computed(() => {
    const row = this.preview();
    if (!row) return '';
    if (row.filter.report === 'USERS') return '';
    const basis = row.filter.basis === 'SERVICE' ? 'Service date' : 'Created date';
    const from = displayDay(row.from ?? '');
    const to = displayDay(row.to ?? '');
    const dates =
      from && to ? from + ' – ' + to : from ? 'From ' + from : to ? 'Through ' + to : 'All dates';
    return basis + ' · ' + dates;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    this.refresh();
  }

  protected authorized() {
    const { accountId, role, changeRequired } = this.auth.userData;
    return (
      accountId === this.owner &&
      !!role &&
      access.exports.includes(role) &&
      !changeRequired &&
      this.generation === this.auth.generation
    );
  }

  protected change(patch: Partial<Selection>) {
    const previous = this.settings();
    const next = { ...previous, ...patch };
    this.restored.set(false);
    this.settings.set(next);
    this.auth.rememberTask('exports', this.owner, next, false);
    // A blur may reformat the same complete ISO day as MM/DD/YYYY.
    if (!dateError(previous) && !this.issue() && matches(filterFor(previous), filterFor(next)))
      return;
    this.refresh();
  }

  protected showAll() {
    this.change({ range: 'ALL' });
    this.preset()?.nativeElement.focus();
  }

  protected refresh(stale = false) {
    this.request?.unsubscribe();
    this.preview.set(null);
    this.failure.set('');
    this.message.set('');
    this.busy.set(null);
    if (!this.authorized() || this.issue()) return;
    const filter = filterFor(this.settings());
    this.busy.set('preview');
    // Anchor the server's lifetime to the start of this request. A skewed
    // device wall clock must not make a fresh snapshot appear expired.
    const started = performance.now();
    this.request = this.reports.preview(filter).subscribe({
      next: (row) => {
        this.busy.set(null);
        if (
          !this.authorized() ||
          !this.checkControls(false) ||
          !matches(filter, filterFor(this.settings()))
        )
          return;
        const lifetime = Date.parse(row?.expiresAt) - Date.parse(row?.asOf);
        if (
          !row?.snapshotId ||
          !row.filter ||
          !matches(filter, row.filter) ||
          !Number.isFinite(lifetime) ||
          lifetime < 1
        ) {
          this.failure.set('Couldn’t verify the preview. Try again.');
          return;
        }
        this.deadline = started + lifetime;
        this.preview.set(row);
        if (stale)
          this.message.set(
            'The previous report is no longer available. Review the updated preview before downloading.'
          );
      },
      error: (error) => this.failed(error?.status),
    });
  }

  private failed(status: number) {
    const downloading = this.busy() === 'download';
    this.busy.set(null);
    this.message.set('');
    if ([401, 403, 303].includes(status) || !this.authorized()) {
      this.preview.set(null);
      return;
    }
    if (status === 409 && downloading) {
      this.refresh(true);
      return;
    }
    if (status === 422) {
      this.preview.set(null);
      this.failure.set(
        this.dpms()
          ? 'The report exceeds the Excel export limits. Try a shorter date range.'
          : 'The balance report exceeds the Excel export limits.'
      );
      return;
    }
    this.failure.set(
      status === 503
        ? 'Reports are busy. Try again in a moment.'
        : downloading
          ? 'Couldn’t prepare the file. Try Download Excel again.'
          : 'Couldn’t load the preview. Your report settings are unchanged.'
    );
  }

  protected reviewFilters() {
    const issue = this.issue();
    if (issue) (issue.field === 'from' ? this.from() : this.through())?.focus();
    else this.basis()?.nativeElement.focus();
  }

  protected checkBound(event: Event) {
    if (event.target instanceof HTMLInputElement) this.checkControls();
  }

  // Autofill and restored browser controls may change without an input event.
  private checkControls(focusError = true) {
    if (!this.dpms()) return true;
    const state = this.settings();
    const basis = this.basis()!.nativeElement.value as ReportBasis;
    const range = this.preset()!.nativeElement.value as ReportRange;
    const from = this.from()?.rawText ?? state.from;
    const to = this.through()?.rawText ?? state.to;
    if (basis !== state.basis || range !== state.range || from !== state.from || to !== state.to) {
      this.change({ basis, range, from, to });
    }
    const issue = this.issue();
    if (issue && focusError) this.reviewFilters();
    return !issue;
  }

  protected download() {
    if (!this.authorized() || this.busy() || !this.checkControls()) return;
    const row = this.preview();
    if (!row?.count) return;
    if (performance.now() >= this.deadline || !matches(row.filter, filterFor(this.settings()))) {
      this.refresh(true);
      return;
    }
    this.failure.set('');
    this.message.set('');
    this.busy.set('download');
    this.request = this.reports.download(row).subscribe({
      next: (file) => {
        this.busy.set(null);
        if (!this.authorized() || !this.checkControls() || this.preview() !== row) return;
        const link = document.createElement('a');
        link.download = row.filename;
        link.href = URL.createObjectURL(file);
        try {
          link.click();
          this.message.set('Excel file prepared.');
        } finally {
          window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        }
      },
      error: (error) => this.failed(error?.status),
    });
  }
}
