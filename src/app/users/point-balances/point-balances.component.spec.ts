import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { PointBalancesComponent } from './point-balances.component';

const api = environment.baseUrl + '/admin-jobs';
const uuid = '748712f1-979e-4327-adf8-97482a29582f';
const path = api + '/' + uuid;
const lee = { id: 2, name: 'Pat Lee', points: -1, hidden: 2, recent: 1, pending: 1 };
const yu = { id: 3, name: 'Alex Yu', points: 0, hidden: 0, recent: 0, pending: 0 };
const counts = {
  total: 2,
  changed: 1,
  zero: 1,
  hidden: 2,
  recent: 1,
  pending: 1,
  deleted: 0,
  surviving: 0,
};
const impact = { ...counts, rows: [lee, yu] };
const saved = {
  requestId: uuid,
  createdAt: '2026-03-12T17:00:00Z',
  acknowledged: false,
  status: 'REGISTERED',
  input: { kind: 'RESET' },
};
const applied = {
  ...saved,
  status: 'APPLIED',
  resolvedAt: '2026-03-12T17:05:00Z',
  impact: { ...counts, rows: [] },
};
const roster = [
  { ...lee, managerId: 2, email: 'pat@example.test', revision: 3, eligible: true },
  { ...yu, managerId: 2, email: 'alex@example.test', revision: 2, eligible: false },
  {
    ...yu,
    name: 'Bo Ray',
    managerId: 4,
    id: 4,
    email: 'bo@example.test',
    revision: 5,
    eligible: true,
  },
];

describe('Point balances and account removal', () => {
  let fixture: ComponentFixture<PointBalancesComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let task: unknown;
  const user = signal({ accountId: 1, role: 'ADMIN' });
  const interrupt = jasmine.createSpy('interrupt');

  beforeEach(() => {
    task = undefined;
    interrupt.calls.reset();
    user.set({ accountId: 1, role: 'ADMIN' });
    query = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            get userData() {
              return user();
            },
            taskState: () => task,
            rememberTask: (_key: string, _owner: number, value: unknown) => (task = value),
            interrupt,
          },
        },
        { provide: ActivatedRoute, useValue: { queryParamMap: query } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const find = (selector: string) => root.querySelector<HTMLInputElement>(selector)!;
  const text = () => root.textContent!.replace(/\s+/g, ' ');
  const button = (label: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === label)!;
  function click(label: string) {
    button(label).click();
    fixture.detectChanges();
  }
  function edit(selector: string, value: string, event = 'input') {
    const field = find(selector);
    field.value = value;
    field.dispatchEvent(new Event(event));
    fixture.detectChanges();
  }
  function mount(params: Record<string, string> = {}) {
    query.next(convertToParamMap(params));
    fixture = TestBed.createComponent(PointBalancesComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
  }
  function load(jobs: object[] = [], people?: object[]) {
    http.expectOne(api).flush(jobs);
    if (people) http.expectOne(environment.baseUrl + '/roster').flush({ rows: people });
    fixture.detectChanges();
  }
  function register(label: string, input: object, preview: object) {
    click(label);
    const req = http.expectOne((r) => r.url.endsWith('/register'));
    expect(req.request.body).toEqual(input);
    const requestId = req.request.url.split('/').slice(-2)[0];
    req.flush({ ...saved, requestId, input, impact: preview });
    fixture.detectChanges();
    return api + '/' + requestId;
  }
  function check(job: object) {
    http.expectOne({ method: 'POST', url: path + '/revalidate' }).flush(job);
    fixture.detectChanges();
  }

  it('searches the reset impact without changing the scope, requires exact RESET and sends once', () => {
    mount();
    load();
    const scope = register('Review reset', saved.input, impact);
    expect(text()).toContain('−1 pt');
    expect(text()).toContain('0 pts');
    edit('input[type=search]', 'pat');
    expect(text()).not.toContain(yu.name);
    expect(text()).toContain(lee.name);
    expect(text()).toContain('2 eligible accounts');
    edit('#confirmation', 'RESET ');
    click('Reset part-time balances');
    expect(document.activeElement).toBe(find('#confirmation'));
    http.expectNone(scope + '/execute');
    edit('#confirmation', 'RESET');
    const confirm = button('Reset part-time balances');
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
      repeat: true,
    });
    confirm.dispatchEvent(event);
    expect(event.defaultPrevented).toBeTrue();
    confirm.click();
    confirm.click();
    const req = http.expectOne(scope + '/execute');
    expect(req.request.body).toEqual({ confirmation: 'RESET' });
    req.flush({ ...applied, requestId: scope.split('/').pop() });
    fixture.detectChanges();
    expect(text()).toContain('Balances reset');
    expect(text()).not.toContain(lee.name);
    click('Done');
    http.expectOne(scope + '/acknowledge').flush(null);
    load();
    expect(document.activeElement).toBe(button('Review reset'));
  });

  it('recovers a revalidated saved review without a live confirmation and withdraws stale work on resume', () => {
    mount({ job: uuid });
    check({ ...saved, impact });
    expect(find('#confirmation')).toBeNull();
    click('Review again');
    edit('#confirmation', 'RESET');
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    fixture.detectChanges();
    expect(find('#confirmation')).toBeNull();
    check({ ...saved, status: 'REJECTED', reason: 'STALE' });
    expect(text()).toContain('changed');
    expect(button('Review again')).toBeUndefined();
    expect(text()).not.toContain(lee.name);
  });

  it('conceals private data on access loss and ignores replies for another owner', () => {
    mount({ job: uuid });
    check({ ...saved, impact });
    click('Review again');
    edit('#confirmation', 'RESET');
    click('Reset part-time balances');
    http.expectOne(path + '/execute').flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(text()).not.toContain(lee.name);
    expect(text()).not.toContain(uuid);
    fixture.destroy();
    mount({ job: uuid });
    user.set({ accountId: 9, role: 'ADMIN' });
    check({ ...saved, impact });
    expect(text()).not.toContain(uuid);
  });

  it('directs an admin to repair a missing address before deletion', () => {
    mount({ delete: '2' });
    load([], [{ ...roster[0], email: '  ' }]);
    expect(text()).toContain('Add an email address');
    expect(button('Review deletion')).toBeUndefined();
  });

  it('requires an eligible replacement, excludes self-reports, and confirms the exact target email', () => {
    mount({ delete: '2' });
    load([], roster);
    expect(Array.from(root.querySelectorAll('option')).map((o) => o.value)).toEqual(['', '4']);
    expect(button('Review deletion').disabled).toBeTrue();
    edit('select', '4', 'change');
    const scope = register(
      'Review deletion',
      { kind: 'DELETE', targetId: 2, replacementId: 4 },
      {
        ...counts,
        total: 1,
        deleted: 7,
        surviving: 6,
        rows: [yu],
        target: roster[0],
        replacement: roster[2],
      }
    );
    expect(text()).toContain('7');
    expect(text()).toContain('6');
    expect(text()).toContain('Bo Ray');
    expect(text()).toContain('Alex Yu');
    edit('#confirmation', 'Pat@example.test');
    click('Delete account');
    http.expectNone(scope + '/execute');
    edit('#confirmation', 'pat@example.test');
    click('Delete account');
    const req = http.expectOne(scope + '/execute');
    expect(req.request.body).toEqual({ confirmation: 'pat@example.test' });
    req.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain('unconfirmed');
    expect(text()).toContain(scope.split('/').pop()!);
    expect(button('Delete account')).toBeUndefined();
    click('Check status');
    http.expectOne(scope + '/revalidate').flush({
      ...saved,
      requestId: scope.split('/').pop(),
      input: { kind: 'DELETE', targetId: 2, replacementId: 4 },
      status: 'REJECTED',
      reason: 'STALE',
    });
    fixture.detectChanges();
    expect(text()).toContain('changed');
  });
  it('defaults to all users and sends a distinct audience only after review', () => {
    mount();
    load();
    expect(find('#audience').value).toBe('ALL');
    edit('#audience', 'PART_TIME', 'change');
    const scope = register('Review email', { kind: 'EMAIL', audience: 'PART_TIME' }, impact);
    expect(text()).toContain('Part-time users');
    expect(text()).toContain('2 recipients');
    click('Send balances');
    const req = http.expectOne(scope + '/execute');
    expect(req.request.body).toEqual({ confirmation: 'SEND' });
    req.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain('unconfirmed');
    expect(button('Send balances')).toBeUndefined();
    fixture.destroy();
    mount();
    load();
    expect(find('#audience').value).toBe('PART_TIME');
    expect(button('Review email')).toBeUndefined();
    expect(button('Review reset')).toBeDefined();
    expect(text()).toContain(scope.split('/').pop()!);
  });

  it('shows all mail statuses with stable references and retries only the failed attempt', () => {
    const messages = ['UNATTEMPTED', 'ACCEPTED', 'FAILED', 'UNCONFIRMED', 'HELD'].map(
      (status, i) => ({
        status,
        recipientId: i + 1,
        reference: uuid.slice(0, -1) + i,
        attempt: 1,
      })
    );
    const receipt = {
      ...applied,
      input: { kind: 'EMAIL', audience: 'ALL' },
      impact: { ...counts, rows: [], total: 5 },
      messages,
    };
    mount({ job: uuid });
    check(receipt);
    for (const m of messages) {
      expect(text()).toContain(m.reference);
      expect(text().toUpperCase()).toContain(m.status);
    }
    expect(
      Array.from(root.querySelectorAll('button')).filter((b) => b.textContent?.includes('Retry'))
        .length
    ).toBe(1);
    click('Retry for account #3');
    const req = http.expectOne(path + '/retry');
    expect(req.request.body).toEqual({ reference: messages[2].reference, attempt: 1 });
    messages[2] = { ...messages[2], attempt: 2, status: 'UNATTEMPTED' };
    req.flush(receipt);
    fixture.detectChanges();
    expect(button('Retry for account #3')).toBeUndefined();
    click('Check status');
    check(receipt);
  });

  it('reopens the winner after a conflicting registration and keeps unrelated work available', () => {
    mount();
    load();
    click('Review reset');
    http
      .expectOne((r) => r.url.endsWith('/register'))
      .flush(null, { status: 409, statusText: 'Conflict' });
    load([saved]);
    expect(button('Review reset')).toBeUndefined();
    expect(button('Review email')).toBeDefined();
    expect(root.querySelector('a[href*="job="]')?.getAttribute('href')).toContain(uuid);
    expect(find('#confirmation')).toBeNull();
  });

  it('never reuses an old confirmation as the profile or scope changes', () => {
    mount({ job: uuid });
    check({ ...saved, impact });
    click('Review again');
    edit('#confirmation', 'RESET');
    query.next(convertToParamMap({ email: '2' }));
    load([], roster);
    expect(find('#confirmation')).toBeNull();
    expect(find('#audience')).toBeNull();
    const scope = register(
      'Review email',
      { kind: 'EMAIL', audience: 'INDIVIDUAL', targetId: 2 },
      {
        ...counts,
        total: 1,
        target: roster[0],
        rows: [lee],
      }
    );
    expect(text()).toContain(lee.name);
    click('Cancel');
    http.expectOne(scope + '/cancel').flush({
      ...saved,
      requestId: scope.split('/').pop(),
      input: { kind: 'EMAIL', audience: 'INDIVIDUAL', targetId: 2 },
      status: 'REJECTED',
      reason: 'CANCELED',
    });
    fixture.detectChanges();
    expect(text()).toContain('canceled');
  });

  it('withdraws a review when the response references a different account', () => {
    mount({ email: '2' });
    load([], roster);
    register(
      'Review email',
      { kind: 'EMAIL', audience: 'INDIVIDUAL', targetId: 2 },
      { ...counts, total: 1, target: roster[1], rows: [yu] }
    );
    expect(button('Send balances')).toBeUndefined();
    expect(text()).not.toContain(yu.name);
    expect(button('Check status')).toBeDefined();
  });

  it('replays a missing registration with the same reference and payload, without confirming it', () => {
    mount();
    load();
    click('Review reset');
    const req = http.expectOne((r) => r.url.endsWith('/register'));
    const id = req.request.url.split('/').slice(-2)[0];
    req.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(button('Retry registration')).toBeUndefined();
    click('Check status');
    http
      .expectOne(api + '/' + id + '/revalidate')
      .flush(null, { status: 404, statusText: 'Missing' });
    fixture.detectChanges();
    click('Retry registration');
    const retry = http.expectOne(req.request.url);
    expect(retry.request.body).toEqual(req.request.body);
    retry.flush({ ...saved, requestId: id, impact });
    fixture.detectChanges();
    expect(button('Review again')).toBeDefined();
    expect(find('#confirmation')).toBeNull();
  });

  it('blocks self-deletion and ambiguous links before requesting a roster', () => {
    mount({ delete: '1' });
    expect(text()).toContain('your own account');
    query.next(convertToParamMap({ delete: '2', email: '2' }));
    fixture.detectChanges();
    expect(text()).toContain('unavailable');
    expect(button('Review deletion')).toBeUndefined();
    expect(button('Review email')).toBeUndefined();
    http.expectNone(api);
  });

  it('restores the replacement only while the manager remains eligible', () => {
    mount({ delete: '2' });
    load([], roster);
    edit('select', '4', 'change');
    fixture.destroy();
    mount({ delete: '2' });
    load([], roster);
    expect(find('select').value).toBe('4');
    expect(text()).toContain('Restored');
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    load([], roster.slice(0, 2));
    expect(find('select').value).toBe('');
    expect(button('Review deletion').disabled).toBeTrue();
  });

  it('does not offer a confirmation for an empty reset or a partially loaded preview', () => {
    mount({ job: uuid });
    check({ ...saved, status: 'REJECTED', reason: 'NO_CHANGE' });
    expect(text()).toContain('no approved records to hide');
    expect(button('Review again')).toBeUndefined();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    check({ ...saved, impact: { ...impact, rows: [lee] } });
    expect(button('Review again')).toBeUndefined();
    expect(button('Check status')).toBeDefined();
  });

  it('does not show identifying preview data from an invalid terminal response', () => {
    mount({ job: uuid });
    check({ ...applied, impact: { ...impact, target: roster[0] } });
    expect(text()).not.toContain(lee.name);
    expect(button('Check status')).toBeDefined();
  });

  const single = {
    ...applied,
    input: { kind: 'EMAIL', audience: 'INDIVIDUAL', targetId: 2 },
    impact: { ...counts, total: 1, rows: [] },
  };
  const message = { recipientId: 2, attempt: 1, status: 'UNATTEMPTED', reference: uuid };
  it('checks progress until no messages remain in the queue, without moving focus', fakeAsync(() => {
    mount({ job: uuid });
    check({ ...single, messages: [message] });
    button('Done').focus();
    tick(5000);
    check({ ...single, messages: [{ ...message, status: 'ACCEPTED' }] });
    expect(document.activeElement).toBe(button('Done'));
    expect(text()).toContain('Account #2 · Accepted');
    tick(5000);
    http.expectNone(path + '/revalidate');
  }));

  it('refreshes the existing attempt after a concurrent retry instead of offering another send', () => {
    mount({ job: uuid });
    check({ ...single, messages: [{ ...message, status: 'FAILED' }] });
    click('Retry for account #2');
    http.expectOne(path + '/retry').flush(null, { status: 409, statusText: 'Conflict' });
    check({ ...single, messages: [{ ...message, status: 'UNCONFIRMED', attempt: 2 }] });
    expect(text()).toContain('Unconfirmed');
    expect(button('Retry for account #2')).toBeUndefined();
  });

  it('checks an in-flight final message for a bounded time and never retries an ambiguous outcome', fakeAsync(() => {
    mount({ job: uuid });
    const unknown = { ...single, messages: [{ ...message, status: 'UNCONFIRMED' }] };
    check(unknown);
    for (let i = 0; i < 3; i++) {
      tick(5000);
      check(unknown);
      expect(button('Retry for account #2')).toBeUndefined();
    }
    tick(30000);
    http.expectNone(path + '/revalidate');
    http.expectNone(path + '/retry');
    expect(button('Check status')).toBeDefined();
  }));

  it('updates an in-flight final message when the provider accepts it', fakeAsync(() => {
    mount({ job: uuid });
    check({ ...single, messages: [{ ...message, status: 'UNCONFIRMED' }] });
    tick(5000);
    check({ ...single, messages: [{ ...message, status: 'ACCEPTED' }] });
    expect(text()).toContain('Account #2 · Accepted');
    tick(30000);
    http.expectNone(path + '/revalidate');
  }));

  it('shows one distinguishing label per name and a readable anonymous replacement on the receipt', () => {
    mount({ job: uuid });
    const input = { kind: 'DELETE', targetId: 2, replacementId: 4 };
    const report = { ...yu, name: 'Alex Yu (Account #3)' };
    check({
      ...saved,
      input,
      impact: { ...counts, total: 1, rows: [report], target: roster[0], replacement: roster[2] },
    });
    expect(text()).toContain(report.name);
    expect(text().match(/#3/g)?.length).toBe(1);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    check({ ...applied, input });
    expect(text()).toContain('Replacement manager Account #4');
  });
});
