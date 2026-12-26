import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { TransferComponent } from './transfer.component';

const api = environment.baseUrl + '/roster';
const transfers = api + '/transfers/';
const key = '748712f1-979e-4327-adf8-97482a29582f';
const source = {
  id: 1,
  name: 'Pat Lee',
  email: 'pat@example.test',
  managerId: 1,
  role: 'Manager',
  eligible: true,
  revision: 5,
  pending: 2,
};
const driver = {
  id: 2,
  name: 'Alex Yu',
  email: 'alex@example.test',
  eligible: false,
  managerId: 1,
  distinguishingLabel: 'West',
  role: 'Driver',
  pending: 3,
  revision: 7,
};
const replacement = {
  id: 4,
  name: 'Robin Dale',
  email: 'robin@example.test',
  managerId: 4,
  role: 'Admin',
  eligible: true,
  revision: 2,
  pending: 0,
};
const rows = [
  source,
  driver,
  { ...driver, id: 3, distinguishingLabel: 'East', pending: 1 },
  replacement,
  { ...replacement, id: 5, name: 'Disabled', eligible: false },
];
const input = {
  sourceId: 1,
  sourceRevision: 5,
  replacementId: 4,
  replacementRevision: 2,
  role: null,
  all: false,
  rows: [{ id: 2, pending: 3, revision: 7 }],
};
const saved = {
  requestId: key,
  status: 'REGISTERED',
  input,
  labels: { 1: 'Pat Lee', 2: 'Alex Yu · West', 4: 'Robin Dale' },
  count: 1,
  pending: 3,
};

describe('Reassign drivers', () => {
  let fixture: ComponentFixture<TransferComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let task: unknown;
  let interrupt: jasmine.Spy;
  let user: WritableSignal<{ accountId: number; role: string }>;

  beforeEach(() => {
    task = undefined;
    interrupt = jasmine.createSpy('interrupt');
    user = signal({ accountId: 4, role: 'ADMIN' });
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
            interrupt,
            taskState: () => task,
            rememberTask: (_key: string, _owner: number, value: unknown) => (task = value),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({ id: '1' })),
            queryParamMap: query,
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function mount() {
    fixture = TestBed.createComponent(TransferComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
  }
  function load(people: object[] = rows, receipts: object[] = []) {
    http.expectOne(api).flush({ rows: people });
    http.expectOne(transfers + 'outstanding').flush(receipts);
    fixture.detectChanges();
  }
  const find = (selector: string) => root.querySelector<HTMLInputElement>(selector)!;
  const text = () => root.textContent!.replace(/\s+/g, ' ');
  const button = (name: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === name)!;
  function click(name: string) {
    button(name).click();
    fixture.detectChanges();
  }
  function select(selector: string, value: string) {
    const item = find(selector);
    item.value = value;
    item.dispatchEvent(new Event(item.type === 'search' ? 'input' : 'change'));
    fixture.detectChanges();
  }
  function toggle(selector: string) {
    find(selector).click();
    fixture.detectChanges();
  }
  function register() {
    select('#transfer-replacement', '4');
    click('Review transfer');
    const req = http.expectOne((r) => r.url.endsWith('/register'));
    expect(req.request.method).toBe('POST');
    const requestId = req.request.url.split('/').slice(-2)[0];
    return { req, requestId, path: transfers + requestId };
  }

  it('filters by distinguishing label without losing the selected subset, then reviews before execution', () => {
    mount();
    load();
    expect(button('Review transfer').disabled).toBeTrue();
    expect(find('#transfer-replacement').textContent).not.toContain('Pat Lee');
    expect(find('#transfer-replacement').textContent).not.toContain('Disabled');
    toggle('[data-person-id="2"]');
    select('#transfer-search', 'east');
    load();
    expect(find('[data-person-id="2"]')).toBeNull();
    expect(find('[data-person-id="3"]')).toBeTruthy();
    expect(text()).toContain('1 selected');
    const { req, requestId, path } = register();
    expect(req.request.body).toEqual(input);
    req.flush({ ...saved, requestId });
    fixture.detectChanges();
    expect(text()).toContain('Alex Yu · West');
    expect(text()).toContain('3 pending');
    expect(text()).not.toContain('East');
    expect(find('#transfer-role')).toBeNull();
    const confirm = button('Confirm transfer');
    confirm.click();
    confirm.click();
    fixture.detectChanges();
    const execute = http.expectOne(path + '/execute');
    expect(execute.request.body).toBeNull();
    execute.flush({ ...saved, requestId, status: 'APPLIED' });
    fixture.detectChanges();
    expect(text()).toContain('Transfer complete');
    click('Done');
    http.expectOne(path + '/acknowledge').flush(null);
    load(rows.filter((r) => r.id !== 2));
    expect(find('[data-person-id="2"]')).toBeNull();
  });

  it('pins an individual link to that one account and refuses stale or ambiguous links', () => {
    query.next(convertToParamMap({ only: '2' }));
    mount();
    load();
    expect(find('#transfer-all')).toBeNull();
    expect(find('#transfer-role')).toBeNull();
    expect(text()).toContain('West');
    const { req, requestId } = register();
    expect(req.request.body).toEqual(input);
    req.flush({ ...saved, requestId, status: 'REJECTED' });
    fixture.detectChanges();
    expect(text()).toContain('Transfer not applied');
    for (const only of ['7', ['2', '3'], '', '2.0']) {
      query.next(convertToParamMap({ only }));
      load();
      expect(button('Review transfer')).toBeUndefined();
      expect(text()).toContain('unavailable');
    }
  });

  it('forces all reports including self when review rights end and sends the exact pending total', () => {
    mount();
    load();
    select('#transfer-role', 'Supervisor');
    expect(find('#transfer-all').checked).toBeTrue();
    expect(find('#transfer-all').disabled).toBeTrue();
    expect(find('[data-person-id="1"]').checked).toBeTrue();
    expect(text()).toContain('6 pending');
    const { req } = register();
    expect(req.request.body).toEqual({
      ...input,
      role: 'Supervisor',
      all: true,
      rows: rows.slice(0, 3).map(({ id, revision, pending }) => ({ id, revision, pending })),
    });
  });

  it('allows only an explicit role change with no reports and no replacement', () => {
    mount();
    load([{ ...source, managerId: 4 }, replacement]);
    expect(find('#transfer-replacement')).toBeNull();
    expect(button('Review transfer').disabled).toBeTrue();
    select('#transfer-role', 'Driver');
    click('Review transfer');
    expect(http.expectOne((r) => r.url.endsWith('/register')).request.body).toEqual({
      ...input,
      replacementId: null,
      replacementRevision: null,
      role: 'Driver',
      all: true,
      rows: [],
    });
  });

  it('supports all without a role change and blocks changing the acting admin’s role', () => {
    user.set({ accountId: 1, role: 'ADMIN' });
    mount();
    load([{ ...source, role: 'Admin' }, driver, replacement]);
    expect(find('#transfer-role')).toBeNull();
    toggle('#transfer-all');
    const { req } = register();
    expect(req.request.body.all).toBeTrue();
    expect(req.request.body.role).toBeNull();
    expect(req.request.body.rows.length).toBe(2);
  });

  it('keeps an uncertain registration in this account’s task across navigation and only replays the identical registration on a missing receipt', () => {
    mount();
    load();
    toggle('[data-person-id="2"]');
    const { req, path, requestId } = register();
    req.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain(requestId);
    expect(button('Review transfer')).toBeUndefined();
    fixture.destroy();
    mount();
    load();
    click('Check status');
    http.expectOne(path).flush(null, { status: 404, statusText: 'Not found' });
    fixture.detectChanges();
    expect(button('Review transfer')).toBeUndefined();
    click('Retry registration');
    const replay = http.expectOne(path + '/register');
    expect(replay.request.body).toEqual(input);
    replay.flush({ ...saved, requestId });
    fixture.detectChanges();
    expect(button('Confirm transfer')).toBeUndefined();
    click('Review saved transfer');
    click('Confirm transfer');
    http.expectOne(path + '/execute').error(new ProgressEvent('error'));
    fixture.detectChanges();
    click('Check status');
    http.expectOne(path).flush({ ...saved, requestId, status: 'APPLIED' });
    fixture.detectChanges();
    expect(text()).toContain('Transfer complete');
  });

  it('recovers by source after reload, even after role loss, without using current names or assuming a saved confirmation', () => {
    mount();
    load(
      [{ ...source, role: 'Driver', name: 'Changed', eligible: false, managerId: 4 }, replacement],
      [
        {
          ...saved,
          requestId: '928712f1-979e-4327-adf8-97482a29582f',
          input: { ...input, sourceId: 4 },
        },
        saved,
      ]
    );
    expect(root.querySelectorAll('[data-request-id]').length).toBe(1);
    expect(text()).toContain('Pat Lee');
    expect(text()).toContain('Alex Yu · West');
    expect(button('Confirm transfer')).toBeUndefined();
    click('Review saved transfer');
    click('Cancel transfer');
    http.expectOne(transfers + key + '/cancel').flush({ ...saved, status: 'REJECTED' });
    fixture.detectChanges();
    expect(text()).toContain('Transfer not applied');
    expect(button('Confirm transfer')).toBeUndefined();
  });

  it('never executes a different request or a changed echo', () => {
    mount();
    load();
    toggle('[data-person-id="2"]');
    const { req, path, requestId } = register();
    req.flush(saved);
    fixture.detectChanges();
    expect(button('Confirm transfer')).toBeUndefined();
    click('Check status');
    http.expectOne(path).flush({ ...saved, requestId, input: { ...input, all: true } });
    fixture.detectChanges();
    expect(button('Confirm transfer')).toBeUndefined();
    expect(button('Check status')).toBeDefined();
  });

  it('preserves valid edits after rejection, drops an ineligible replacement and refreshes reviewed counts', () => {
    mount();
    load();
    toggle('[data-person-id="2"]');
    const { req, requestId } = register();
    req.flush({ ...saved, requestId, status: 'REJECTED' });
    fixture.detectChanges();
    click('Done');
    http.expectOne(transfers + requestId + '/acknowledge').flush(null);
    load([source, { ...driver, pending: 4 }, { ...replacement, eligible: false }]);
    expect(find('[data-person-id="2"]').checked).toBeTrue();
    expect(button('Review transfer').disabled).toBeTrue();
    expect(text()).toContain('4 pending');
  });

  it('fails closed on unavailable outstanding transfers and conceals private details after losing authority', () => {
    mount();
    http.expectOne(api).flush({ rows });
    http.expectOne(transfers + 'outstanding').error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(button('Review transfer')).toBeUndefined();
    click('Retry');
    load(rows, [saved]);
    expect(text()).toContain('Alex Yu');
    user.set({ accountId: 4, role: 'MANAGER' });
    fixture.detectChanges();
    expect(text()).not.toContain('Alex Yu');
    expect(button('Review saved transfer')).toBeUndefined();
  });

  it('restores visible choices and clears a saved replacement when all reports have left', () => {
    mount();
    load();
    select('#transfer-role', 'Analyst');
    select('#transfer-replacement', '4');
    fixture.destroy();
    mount();
    load();
    expect(find('#transfer-role').value).toBe('Analyst');
    expect(find('#transfer-replacement').value).toBe('4');
    click('Refresh');
    load([{ ...source, managerId: 4 }, replacement]);
    expect(find('#transfer-replacement')).toBeNull();
    click('Review transfer');
    const body = http.expectOne((r) => r.url.endsWith('/register')).request.body;
    expect(body.role).toBe('Analyst');
    expect(body.replacementId).toBeNull();
    expect(body.replacementRevision).toBeNull();
  });

  it('recovers a committed transfer after reload on a stale individual link, retaining the receipt if acknowledgement fails', () => {
    query.next(convertToParamMap({ only: '2' }));
    mount();
    load([source, replacement], [{ ...saved, status: 'APPLIED' }]);
    expect(text()).toContain('Transfer complete');
    expect(text()).toContain('Alex Yu · West');
    expect(button('Review transfer')).toBeUndefined();
    click('Done');
    http.expectOne(transfers + key + '/acknowledge').error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain('Couldn’t close');
    expect(text()).toContain(key);
    click('Done');
    http.expectOne(transfers + key + '/acknowledge').flush(null);
    load([source, replacement]);
    expect(text()).toContain('unavailable');
  });

  it('discards the confirmation on navigation and suppresses held key activation', () => {
    mount();
    load(rows, [saved]);
    click('Review saved transfer');
    const keydown = new KeyboardEvent('keydown', {
      key: 'Enter',
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    button('Confirm transfer').dispatchEvent(keydown);
    expect(keydown.defaultPrevented).toBeTrue();
    fixture.destroy();
    mount();
    load(rows, [saved]);
    expect(button('Confirm transfer')).toBeUndefined();
    expect(button('Review saved transfer')).toBeDefined();
  });

  it('rechecks membership during search without dropping the field or using a removed selection', () => {
    mount();
    load();
    toggle('[data-person-id="2"]');
    select('#transfer-replacement', '4');
    const search = find('#transfer-search');
    select('#transfer-search', 'West');
    expect(button('Review transfer').disabled).toBeTrue();
    load(rows.filter((r) => r.id !== 2));
    expect(find('#transfer-search')).toBe(search);
    expect(text()).toContain('No matching accounts');
    expect(text()).toContain('0 selected');
    expect(button('Review transfer').disabled).toBeTrue();
  });

  it('rechecks a browser-restored page and requires a new review of an outstanding transfer', () => {
    mount();
    load(rows, [saved]);
    click('Review saved transfer');
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    fixture.detectChanges();
    expect(button('Confirm transfer')).toBeUndefined();
    load(rows, [saved]);
    expect(button('Review saved transfer')).toBeDefined();
  });

  it('conceals frozen names on access denial even during an outstanding request', () => {
    mount();
    load(rows, [saved]);
    click('Review saved transfer');
    click('Confirm transfer');
    http
      .expectOne(transfers + key + '/execute')
      .flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(text()).not.toContain('Alex Yu');
    expect(button('Check status')).toBeUndefined();
  });

  it('does not treat a second click on Review saved transfer as confirmation', () => {
    mount();
    load(rows, [saved]);
    click('Review saved transfer');
    button('Confirm transfer').dispatchEvent(new MouseEvent('click', { detail: 2, bubbles: true }));
    http.expectNone(transfers + key + '/execute');
    expect(button('Confirm transfer')).toBeDefined();
  });

  it('lets the admin clear restored choices and end the draft without saving', () => {
    mount();
    load();
    select('#transfer-role', 'Supervisor');
    select('#transfer-replacement', '4');
    fixture.destroy();
    mount();
    load();
    click('Clear selections');
    expect(find('#transfer-role').value).toBe('');
    expect(find('#transfer-replacement').value).toBe('');
    expect(find('#transfer-all').checked).toBeFalse();
    expect(button('Review transfer').disabled).toBeTrue();
    fixture.destroy();
    mount();
    load();
    expect(text()).not.toContain('Restored');
  });

  for (const [scenario, only, rejected] of [
    ['another account', '3', input],
    ['all accounts', '2', { ...input, all: true }],
    ['a role change', '2', { ...input, all: true, role: 'Driver' }],
    ['a subset', '2', { ...input, rows: [...input.rows, { id: 3, revision: 7, pending: 1 }] }],
  ] as const) {
    it(
      'does not apply a rejected transfer for ' + scenario + ' to the current individual route',
      () => {
        query.next(convertToParamMap({ only }));
        mount();
        load(rows, [
          {
            ...saved,
            input: rejected,
            status: 'REJECTED',
            count: rejected.rows.length,
            pending: rejected.rows.length === 1 ? 3 : 4,
            labels: { ...saved.labels, 3: 'Alex Yu · East' },
          },
        ]);
        click('Done');
        http.expectOne(transfers + key + '/acknowledge').flush(null);
        load();
        expect(find('#transfer-replacement').value).toBe('');
        expect(button('Review transfer').disabled).toBeTrue();
      }
    );
  }

  it('restores the exact rejected account on an individual route', () => {
    query.next(convertToParamMap({ only: '2' }));
    mount();
    load(rows, [{ ...saved, status: 'REJECTED' }]);
    click('Done');
    http.expectOne(transfers + key + '/acknowledge').flush(null);
    load();
    expect(find('#transfer-replacement').value).toBe('4');
  });

  it('preserves a newer draft in the same scope when acknowledging an old rejection', () => {
    mount();
    load();
    toggle('[data-person-id="3"]');
    click('Refresh');
    load(rows, [{ ...saved, status: 'REJECTED' }]);
    click('Done');
    http.expectOne(transfers + key + '/acknowledge').flush(null);
    load();
    expect(find('[data-person-id="3"]').checked).toBeTrue();
    expect(find('[data-person-id="2"]').checked).toBeFalse();
    expect(find('#transfer-replacement').value).toBe('');
  });

  it('isolates invalid receipts on other sources and still blocks invalid current receipts', () => {
    mount();
    load(rows, [{ ...saved, input: { ...input, sourceId: 4 }, count: 99 }]);
    expect(button('Review transfer')).toBeDefined();
    click('Refresh');
    load(rows, [{ ...saved, count: 99 }]);
    expect(button('Review transfer')).toBeUndefined();
    expect(button('Retry')).toBeDefined();
  });

  it('uses a stable account number for a blank roster or frozen receipt label', () => {
    mount();
    load([{ ...source, name: ' ' }, driver, replacement]);
    expect(text()).toContain('Account #1');
    toggle('[data-person-id="2"]');
    const { req, requestId } = register();
    const blank = { ...saved, requestId, labels: { 1: ' ', 2: '', 4: '  ' } };
    req.flush(blank);
    fixture.detectChanges();
    expect(button('Confirm transfer')).toBeDefined();
    for (const id of [1, 2, 4]) expect(text()).toContain('Account #' + id);
    fixture.destroy();
    mount();
    load(rows, [blank]);
    expect(button('Review saved transfer')).toBeDefined();
    for (const id of [1, 2, 4]) expect(text()).toContain('Account #' + id);
  });

  for (const [reason, projection] of Object.entries({
    empty: [],
    email: [source, { ...driver, email: undefined }, replacement],
    eligible: [source, { ...driver, eligible: undefined }, replacement],
  })) {
    it('withdraws admin access for a downgraded projection missing ' + reason, () => {
      mount();
      load(rows, [saved]);
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      load(projection, [saved]);
      expect(interrupt).toHaveBeenCalledWith(403);
      expect(text()).not.toContain('Alex Yu');
      expect(button('Review saved transfer')).toBeUndefined();
    });
  }
});
