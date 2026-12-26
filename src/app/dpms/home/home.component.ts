import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Observable,
  Subject,
  catchError,
  distinctUntilChanged,
  filter,
  map,
  merge,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { HistoryRow } from '../../models/history';
import { AuthService } from '../../services/auth.service';
import { HistoryService } from '../../services/history.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { LedgerComponent, LedgerRecord } from '../../ui/ledger/ledger.component';
import { NoticeComponent } from '../../ui/notice/notice.component';
import { easternDay, shiftDay } from '../../ui/service-date/service-day';

const calendar = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'medium' });
const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

function record(row: HistoryRow): LedgerRecord {
  const entered = new Date(row.createdAt);
  const enteredDay = easternDay(entered);
  const facts = [
    { label: 'Group', value: row.groupName || 'Unavailable' },
    {
      label: 'Shift time',
      value: row.startTime && row.endTime ? row.startTime + '–' + row.endTime : 'Unavailable',
    },
    { label: 'Location', value: row.location || 'Unavailable' },
    { label: 'Entered', value: eastern.format(entered) },
  ];
  if (row.authorName) facts.push({ label: 'Submitted by', value: row.authorName });
  if (row.source) facts.push({ label: 'Source', value: row.source });
  return {
    id: String(row.id),
    reference: 'DPM-' + row.id,
    name: row.typeName || 'Unavailable',
    points: row.points,
    block: row.block || 'Unavailable',
    shiftDate: calendar.format(new Date(row.date)),
    // An overnight shift can routinely be entered on the following service day.
    enteredDate:
      enteredDay > shiftDay(row.date, 1) ? calendar.format(new Date(enteredDay)) : undefined,
    facts,
    notes: row.notes ?? '',
  };
}

function load<T>(request: Observable<T>) {
  return request.pipe(
    map((value) => {
      if (value == null) throw new Error('Missing response');
      return { status: 'ready' as const, value };
    }),
    catchError(() => of({ status: 'error' as const })),
    startWith({ status: 'loading' as const })
  );
}

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
  imports: [LedgerComponent, SignedPointsPipe, NoticeComponent],
})
export class HomeComponent {
  private readonly auth = inject(AuthService);
  private readonly owner = this.auth.userData.accountId;
  private readonly router = inject(Router);
  private readonly service = inject(HistoryService);
  private readonly links = inject(ActivatedRoute).queryParamMap.pipe(
    map((params) => {
      const ids = params.getAll('dpm');
      return ids.length > 1 ? '' : (ids[0] ?? null);
    }),
    distinctUntilChanged()
  );
  readonly selected = toSignal(this.links, { requireSync: true });
  readonly desktopSize = signal(10);
  readonly role = computed(() => {
    const user = this.auth.userData;
    return user.accountId === this.owner && !user.changeRequired ? user.role : null;
  });

  private readonly session = toObservable(this.role);
  readonly retryBalance = new Subject<void>();
  readonly retryHistory = new Subject<void>();

  readonly balance = toSignal(
    this.session.pipe(
      switchMap((role) =>
        role
          ? this.retryBalance.pipe(
              startWith(undefined),
              switchMap(() => load(this.service.balance()))
            )
          : of(null)
      )
    )
  );

  // Recheck links even on browser Forward within this component. Returning to
  // the collapsed list keeps the current ledger and its reading position.
  readonly history = toSignal(
    this.session.pipe(
      switchMap((role) =>
        role
          ? merge(
              this.retryHistory,
              this.links.pipe(filter((id, index) => index === 0 || id !== null))
            ).pipe(
              switchMap(() =>
                load(this.service.history().pipe(map(({ rows }) => rows.map(record))))
              )
            )
          : of(null)
      )
    )
  );

  navigate(dpm: string | null) {
    void this.router.navigate(['/'], { queryParams: { dpm }, replaceUrl: dpm === null });
  }

  switchAccount() {
    if (!this.auth.logout()) return;
    this.auth.remember(this.router.url, ['ADMIN', 'ANALYST', 'DRIVER', 'MANAGER', 'SUPERVISOR']);
    void this.router.navigateByUrl('/login');
  }
}
