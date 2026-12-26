import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Params, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { StaffEvent } from '../../models/roster';
import { StaffHistoryComponent } from './staff-history.component';

describe('Staff DPM history', () => {
  const person = {
    id: 7,
    name: 'Taylor Hall',
    distinguishingLabel: 'East team',
    points: 83,
    assignedToMe: true,
    pending: 1,
    managerId: 12,
    role: 'Driver',
    fullTime: false,
  };
  const row: StaffEvent = {
    id: 42,
    date: '2023-04-03',
    createdAt: '2023-04-05T01:00:00Z',
    typeName: 'Extra shift',
    groupName: 'Coverage',
    points: -2,
    suggestion: 1,
    applied: 0,
    status: 'Denied',
    block: '006',
    location: 'West garage',
    startTime: '2330',
    endTime: '0130',
    notes: 'Private notes.',
    source: 'AutoGen',
    authorName: 'Sam Lee',
    decisions: [
      { actorId: 33, decision: 'DENY', decidedAt: '2023-04-06T13:21:00Z', adjustment: 0 },
    ],
  };
  const statuses = [
    'Pending',
    'Approved',
    'Denied',
    'Reversed',
    'Hidden',
    'Closed',
    'Closed · reason unavailable',
  ];
  const others = Array.from({ length: 12 }, (_, i) => ({
    ...row,
    id: 99 - i,
    notes: 'Other notes',
    status: statuses[i % statuses.length],
  }));
  const identity = signal({ accountId: 12, role: 'MANAGER', changeRequired: false });
  let fixture: ComponentFixture<StaffHistoryComponent>;
  let root: HTMLElement;
  let params: BehaviorSubject<Params>;
  let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let http: HttpTestingController;
  let saved: unknown;
  let compact: BehaviorSubject<{ matches: boolean }>;
  let navigate: jasmine.Spy;

  beforeEach(() => {
    saved = undefined;
    compact = new BehaviorSubject<{ matches: boolean }>({ matches: false });
    identity.set({ accountId: 12, role: 'MANAGER', changeRequired: false });
    params = new BehaviorSubject<Params>({ id: '7' });
    query = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: BreakpointObserver, useValue: { observe: () => compact } },
        { provide: ActivatedRoute, useValue: { params, queryParamMap: query } },
        {
          provide: AuthService,
          useValue: {
            get userData() {
              return identity();
            },
            taskState: () => saved,
            rememberTask: (_task: string, _owner: number, value: unknown) => (saved = value),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });
  afterEach(() => http.verify());

  function mount(values: Params = {}, embedded?: number) {
    query.next(convertToParamMap(values));
    fixture = TestBed.createComponent(StaffHistoryComponent);
    if (embedded !== undefined) fixture.componentRef.setInput('personId', embedded);
    root = fixture.nativeElement;
    fixture.detectChanges();
  }
  const request = (id = 7) =>
    http.expectOne({ method: 'GET', url: environment.baseUrl + '/roster/' + id + '/history' });
  function answer(rows: StaffEvent[] = [row]) {
    request().flush({
      person: identity().role === 'ADMIN' ? { ...person, revision: 0 } : person,
      rows,
    });
    fixture.detectChanges();
  }
  const record = () => root.querySelector<HTMLButtonElement>('.record')!;
  const input = () => root.querySelector<HTMLInputElement>('input[type=search]')!;
  function search(value: string) {
    input().value = value;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }
  function click(label: string) {
    const button = Array.from(root.querySelectorAll('button')).find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === label
    );
    expect(button).withContext(label).toBeDefined();
    button?.click();
    fixture.detectChanges();
  }

  it('keeps all statuses and historical facts, with no manager actions or query-based recipient override', () => {
    mount({ dpm: '42', personId: '99' }, 99);
    answer([...others, row]);
    expect(root.querySelector('h1')?.textContent).toContain(person.name);
    expect(root.textContent).toContain(person.distinguishingLabel);
    expect(root.textContent).toContain('+83 pts');
    expect(root.querySelector('.pager')?.textContent).toContain('11–13 of 13');
    expect(root.querySelector('.record:focus')?.textContent).toContain('DPM-42');
    const detail = root.querySelector('.extra:not([hidden])')?.textContent;
    for (const fact of [
      'Denied',
      'Recorded points',
      '−2 pts',
      'Applied points',
      '0 pts',
      'Original suggestion',
      '+1 pt',
      '2330–0130',
      'West garage',
      'Coverage',
      'Sam Lee',
      'AutoGen',
      'Apr 4, 2023',
      'EDT',
      '33',
      'DENY',
      'Apr 6, 2023',
      row.notes!,
    ]) {
      expect(detail).withContext(fact).toContain(fact);
    }
    expect(root.querySelector('a[href="/drivers"]')).toBeTruthy();
    expect(root.querySelector('a[href^="/users"],a[href^="/approvals"]')).toBeNull();
    query.next(convertToParamMap({ dpm: '99' }));
    fixture.detectChanges();
    expect(root.textContent).not.toContain(row.notes!);
    answer(others);
    for (const status of statuses)
      expect(root.querySelector('app-ledger')?.textContent).toContain(status);
    expect(root.querySelector('a[href^="/approvals"]')).toBeNull();
  });

  it('pins an approved legacy amount and both zero revisions for an admin reversal', () => {
    identity.update((u) => ({ ...u, role: 'ADMIN' }));
    mount({ tab: 'dpms', dpm: '42' }, 7);
    const review = jasmine.createSpy();
    fixture.componentInstance.reverseApproval.subscribe(review);
    answer([{ ...row, status: 'Approved', revision: 0, points: 120 }]);
    click('Reverse approval');
    expect(review).toHaveBeenCalledOnceWith({
      kind: 'REVERSE',
      recipientId: 7,
      accountRevision: 0,
      eventId: 42,
      eventRevision: 0,
    });
    input().focus();
    fixture.componentRef.setInput('receiptOpen', true);
    fixture.detectChanges();
    compact.next({ matches: true });
    fixture.detectChanges();
    expect(document.activeElement).toBe(input());
    expect(root.textContent).not.toContain('Reverse approval');
    fixture.componentRef.setInput('refreshVersion', 1);
    fixture.detectChanges();
    answer([{ ...row, status: 'Reversed', revision: 1, points: 120 }]);
    expect(root.textContent).toContain('Reversed');
    expect(root.textContent).not.toContain('Reverse approval');
  });

  it('keeps approved records read-only for managers', () => {
    mount({ dpm: '42' });
    answer([{ ...row, status: 'Approved', points: 0 }]);
    expect(root.textContent).not.toContain('Reverse approval');
  });

  it('explains a recorded reset and preserves the historical author reference', () => {
    mount({ dpm: '42' });
    const hidden = {
      ...row,
      status: 'Hidden',
      authorId: 5,
      reset: { actorId: 1, occurredAt: '2026-12-25T17:00:00Z' },
    };
    answer([hidden]);
    expect(root.textContent).toContain('Part-time balance reset');
    expect(root.textContent).toContain('Sam Lee · Account #5');
  });

  it('labels conversion without attributing a legacy closure to an admin', () => {
    mount({ dpm: '42' });
    answer([
      { ...row, status: 'Closed', closure: { actorId: 3, occurredAt: '2026-12-25T17:00:00Z' } },
    ]);
    expect(root.textContent).toContain('Full-time conversion');
    expect(root.textContent).toContain('Account 3');
    click('Refresh history');
    answer([{ ...row, status: 'Closed' }]);
    expect(root.textContent).not.toContain('Full-time conversion');
  });

  it('keeps the approved filter when the selected DPM was just reversed', () => {
    identity.update((u) => ({ ...u, role: 'ADMIN' }));
    saved = { personId: 7, search: '', status: 'Approved', anchor: '42', desktopSize: 10 };
    mount({ dpm: '42' }, 7);
    const other = { ...row, id: 40, revision: 1, status: 'Approved' };
    answer([{ ...other, id: 42 }, other]);
    fixture.componentRef.setInput('refreshVersion', 1);
    fixture.detectChanges();
    answer([{ ...row, status: 'Reversed' }, other]);
    expect(navigate).toHaveBeenCalledWith(['/users', 7], {
      queryParams: { tab: 'dpms', dpm: null },
      replaceUrl: true,
    });
    query.next(convertToParamMap({ tab: 'dpms' }));
    fixture.detectChanges();
    answer([{ ...row, status: 'Reversed' }, other]);
    expect(root.querySelector<HTMLSelectElement>('#history-status')!.value).toBe('Approved');
    expect(record().textContent).toContain('DPM-40');
  });

  it('shows the admin link only for an expanded pending record, preserving the DPMs tab', () => {
    identity.update((u) => ({ ...u, role: 'ADMIN' }));
    params.next({ id: '9' });
    mount({ tab: 'dpms', dpm: '99' }, 7);
    request().flush({ person: { ...person, assignedToMe: false, revision: 0 }, rows: others });
    fixture.detectChanges();
    expect(root.querySelector('h1')).toBeNull();
    expect(root.querySelector('.extra a')?.getAttribute('href')).toBe('/approvals?dpm=99');
    root.querySelectorAll<HTMLButtonElement>('.record')[1].click();
    expect(navigate).toHaveBeenCalledWith(['/users', 7], {
      queryParams: { tab: 'dpms', dpm: '98' },
      replaceUrl: false,
    });
    query.next(convertToParamMap({ tab: 'dpms', dpm: '98' }));
    fixture.detectChanges();
    answer(others);
    expect(root.querySelector('.extra a')).toBeNull();
  });

  it('does not reconstruct missing legacy facts or substitute another record for ambiguous links', () => {
    mount({ dpm: ['42', 'private'] });
    const legacy = {
      ...row,
      points: null,
      applied: null,
      suggestion: undefined,
      decisions: [],
      authorName: undefined,
      createdAt: '',
      date: '',
      status: statuses[6],
    };
    answer([legacy]);
    expect(root.textContent).toContain('This record is unavailable.');
    expect(root.textContent).not.toContain('private');
    expect(root.textContent).not.toContain(row.notes!);
    query.next(convertToParamMap({ dpm: '42' }));
    fixture.detectChanges();
    answer([legacy]);
    const detail = root.querySelector('.extra')!.textContent;
    expect(detail).toContain('Closed · reason unavailable');
    expect(detail).not.toMatch(/0 pts|DENY|1970|Sam Lee/);
    expect(detail.match(/Unavailable/g)?.length).toBeGreaterThanOrEqual(5);
  });

  it('rechecks before opening, discards superseded requests and offers return on reassignment', () => {
    mount();
    answer();
    record().click();
    expect(navigate).toHaveBeenCalledWith(['/drivers', 7], {
      queryParams: { dpm: '42' },
      replaceUrl: false,
    });
    expect(root.textContent).not.toContain(row.notes!);
    query.next(convertToParamMap({ dpm: '42' }));
    fixture.detectChanges();
    const old = request();
    params.next({ id: '8' });
    fixture.detectChanges();
    expect(old.cancelled).toBeTrue();
    request(8).flush(null, { status: 404, statusText: 'Not found' });
    fixture.detectChanges();
    expect(root.textContent).not.toContain(person.name);
    expect(root.textContent).not.toContain(row.notes!);
    expect(root.textContent).toContain('unavailable');
    expect(root.querySelector('a[href="/drivers"]')).toBeTruthy();
    expect(saved).toBeFalsy();
  });

  it('withdraws admin details on a restored page and informs the profile of lost access', () => {
    identity.update((u) => ({ ...u, role: 'ADMIN' }));
    mount({ dpm: '42' }, 7);
    const lost = jasmine.createSpy();
    fixture.componentInstance.accessLost.subscribe(lost);
    answer();
    expect(root.textContent).toContain(row.notes!);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    fixture.detectChanges();
    expect(root.textContent).not.toContain(row.notes!);
    request().flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(lost).toHaveBeenCalled();
    expect(root.querySelector('a[href="/users"]')).toBeTruthy();
  });

  it('clears a disallowed response, and stops all reads when the identity changes', () => {
    mount({ dpm: '42' });
    answer();
    click('Refresh history');
    expect(root.textContent).not.toContain(row.notes!);
    request().flush({ person: { ...person, assignedToMe: false }, rows: [row] });
    fixture.detectChanges();
    expect(root.textContent).not.toContain(person.name);
    expect(root.textContent).not.toContain(row.notes!);
    identity.update((u) => ({ ...u, accountId: 77 }));
    fixture.detectChanges();
    expect(root.textContent.trim()).toBe('');
  });

  for (const role of ['ADMIN', 'MANAGER']) {
    it(
      'withdraws ' + role + ' history when the server role changes despite retained assignment',
      () => {
        identity.update((u) => ({ ...u, role }));
        mount({ dpm: '42' }, role === 'ADMIN' ? 7 : undefined);
        answer();
        expect(root.textContent).toContain(row.notes!);
        const lost = jasmine.createSpy();
        fixture.componentInstance.accessLost.subscribe(lost);
        click('Refresh history');
        request().flush({
          person: role === 'ADMIN' ? person : { ...person, revision: 0 },
          rows: [row],
        });
        fixture.detectChanges();
        expect(lost).toHaveBeenCalled();
        expect(root.textContent).not.toContain(row.notes!);
        expect(root.textContent).not.toContain(person.name);
        expect(saved).toBeFalsy();
      }
    );
  }

  it('keeps focus local and rechecks before displaying a different page after reassignment', () => {
    mount();
    answer(others);
    record().focus();
    fixture.detectChanges();
    http.expectNone(() => true);
    click('Next page');
    expect(root.textContent).not.toContain('DPM-89');
    request().flush(null, { status: 404, statusText: 'Not found' });
    fixture.detectChanges();
    expect(root.textContent).not.toContain(person.name);
    expect(root.querySelector('a[href="/drivers"]')).toBeTruthy();
  });

  it('dismisses an expanded record and restores the target page only after revalidation', () => {
    mount({ dpm: '99' });
    answer(others);
    click('Next page');
    expect(record()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/drivers', 7], {
      queryParams: { dpm: null },
      replaceUrl: true,
    });
    query.next(convertToParamMap({}));
    fixture.detectChanges();
    expect(record()).toBeNull();
    answer(others);
    expect(root.querySelector('.record:focus')?.textContent).toContain('DPM-89');
    expect(root.querySelector('.record[aria-expanded=true]')).toBeNull();
  });

  it('rechecks before increasing the page size or restoring it on desktop', () => {
    mount();
    answer(others);
    root.querySelectorAll<HTMLButtonElement>('.record')[3].focus();
    const size = root.querySelector<HTMLSelectElement>('.page-size')!;
    size.value = '25';
    size.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.textContent).not.toContain('DPM-89');
    answer(others);
    expect(root.querySelector('.record:focus')?.textContent).toContain('DPM-96');
    expect(root.querySelectorAll('.record').length).toBe(12);
    compact.next({ matches: true });
    fixture.detectChanges();
    answer(others);
    expect(root.querySelectorAll('.record').length).toBe(10);
    compact.next({ matches: false });
    fixture.detectChanges();
    expect(root.textContent).not.toContain('DPM-89');
    request().flush(null, { status: 404, statusText: 'Not found' });
    fixture.detectChanges();
    expect(root.textContent).not.toContain(person.name);
  });

  it('rechecks on search, filters the full list and restores only owner-bound reading state', () => {
    mount();
    answer(others);
    input().focus();
    search('Ext');
    const old = request();
    search('Extra');
    expect(old.cancelled).toBeTrue();
    expect(root.textContent).not.toContain(person.name);
    answer(others);
    expect(document.activeElement).toBe(input());
    expect(navigate).not.toHaveBeenCalled();
    click('Next page');
    expect(record()).toBeNull();
    answer(others);
    expect(record().textContent).toContain('DPM-89');
    fixture.destroy();
    expect(JSON.stringify(saved)).not.toContain(person.name);
    expect(JSON.stringify(saved)).not.toContain('Other notes');
    mount();
    answer(others);
    expect(input().value).toBe('Extra');
    expect(document.activeElement).toBe(record());
    expect(record().textContent).toContain('DPM-89');
    const status = root.querySelector<HTMLSelectElement>('#history-status')!;
    status.value = 'Reversed';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    answer(others);
    expect(root.querySelectorAll('.record').length).toBe(2);
    expect(root.querySelector('app-ledger')?.textContent).toContain('DPM-89');
    search('missing');
    answer(others);
    expect(root.textContent).toContain('No matches');
    click('Clear filters');
    answer([]);
    expect(root.textContent).toContain('No DPMs');
  });

  it('never carries search text or page size into a different person on the same route', () => {
    mount();
    answer();
    const size = () => root.querySelector<HTMLSelectElement>('.page-size')!;
    size().value = '25';
    size().dispatchEvent(new Event('change'));
    fixture.detectChanges();
    answer();
    search('Private search');
    answer();
    params.next({ id: '8' });
    fixture.detectChanges();
    expect(input().value).toBe('');
    request(8).flush({ person: { ...person, id: 8 }, rows: [row] });
    fixture.detectChanges();
    expect(record()?.textContent).toContain('DPM-42');
    expect(size().value).toBe('10');
  });

  it('rejects invalid route IDs without fetching and mismatched people without rendering', () => {
    params.next({ id: '007' });
    mount({ dpm: '42' });
    expect(root.textContent).toContain('unavailable');
    http.expectNone(() => true);
    params.next({ id: '8' });
    fixture.detectChanges();
    request(8).flush({ person, rows: [row] });
    fixture.detectChanges();
    expect(root.textContent).toContain('unavailable');
    expect(root.textContent).not.toContain(person.name);
    expect(root.textContent).not.toContain(row.notes!);
  });

  it('conceals a loaded history on role loss and cancels in-flight reads on expiry', () => {
    mount({ dpm: '42' });
    answer();
    expect(root.textContent).toContain(row.notes!);
    identity.update((u) => ({ ...u, role: 'DRIVER' }));
    fixture.detectChanges();
    expect(root.textContent.trim()).toBe('');
    identity.update((u) => ({ ...u, role: 'MANAGER' }));
    fixture.detectChanges();
    const pending = request();
    identity.update((u) => ({ ...u, changeRequired: true }));
    fixture.detectChanges();
    expect(pending.cancelled).toBeTrue();
    expect(root.textContent.trim()).toBe('');
  });

  it('restores the selected status visibly, and an explicit conflicting deep link clears it', () => {
    mount();
    answer(others);
    const status = () => root.querySelector<HTMLSelectElement>('#history-status')!;
    status().value = 'Reversed';
    status().dispatchEvent(new Event('change'));
    fixture.detectChanges();
    answer(others);
    fixture.destroy();
    mount();
    answer(others);
    expect(status().value).toBe('Reversed');
    query.next(convertToParamMap({ dpm: '99' }));
    fixture.detectChanges();
    answer(others);
    expect(status().value).toBe('');
    expect(root.querySelector('.record:focus')?.textContent).toContain('DPM-99');
  });

  it('cancels a pending link while a filter change is navigating back to the list', () => {
    mount({ dpm: '42' });
    const expanding = request();
    search('Other');
    expect(expanding.cancelled).toBeTrue();
    expect(navigate).toHaveBeenCalledWith(['/drivers', 7], {
      queryParams: { dpm: null },
      replaceUrl: true,
    });
    query.next(convertToParamMap({}));
    fixture.detectChanges();
    answer();
    expect(input().value).toBe('Other');
    expect(root.textContent).toContain('No matches');
  });

  it('restores scroll on Back to a previously focused row', () => {
    const scroll: jasmine.Spy = spyOn(window, 'scrollTo');
    mount();
    answer();
    record().focus();
    record().click();
    query.next(convertToParamMap({ dpm: '42' }));
    fixture.detectChanges();
    answer();
    scroll.calls.reset();
    query.next(convertToParamMap({}));
    fixture.detectChanges();
    answer();
    expect(scroll).toHaveBeenCalledWith({ top: window.scrollY, behavior: 'instant' });
    expect(document.activeElement).toBe(record());
  });

  it('separates a failed load from empty history and keeps the intended row through Retry and Back', () => {
    mount({ dpm: '42' });
    request().flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(root.textContent).not.toContain('No DPMs');
    click('Retry history');
    answer([...others, row]);
    expect(root.textContent).toContain(row.notes!);
    query.next(convertToParamMap({}));
    fixture.detectChanges();
    answer([...others, row]);
    expect(root.querySelector('.record:focus')?.textContent).toContain('DPM-42');
    expect(root.textContent).not.toContain(row.notes!);
  });
});
