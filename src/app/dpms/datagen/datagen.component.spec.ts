import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { DatagenComponent } from './datagen.component';

describe('Excel reports', () => {
  const api = environment.baseUrl + '/datagen/';
  const defaults = { report: 'DPMS', basis: 'CREATED', range: 'LAST_30' };
  const custom = { ...defaults, range: 'CUSTOM' };
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const result = {
    snapshotId: '90c016a0-16e4-4dbe-a83e-4234d6f28148',
    filter: defaults,
    scope: 'MY_DRIVERS',
    count: 7,
    asOf: '2026-03-09T03:45:00Z',
    from: '2026-02-07',
    to: '2026-03-08',
    filename: 'DPMs-my-drivers-created-2026-02-07_to_2026-03-08.xlsx',
    columns: ['First Name', 'Last Name', 'Points', 'Created', 'Driver ID', 'Submitter ID'],
    sample: Array.from({ length: 5 }, (_, i) => ({
      name: 'Driver ' + i,
      ...(i === 0 ? { id: 287 } : {}),
      points: -1,
      service: '2026-03-01',
      created: '2026-03-07',
      type: 'Missed trip',
      status: 'Pending',
    })),
  };

  function setup() {
    let saved: unknown;
    const auth = {
      userData: { accountId: 4, role: 'MANAGER', changeRequired: false },
      generation: 1,
      taskState: () => saved,
      rememberTask: jasmine.createSpy().and.callFake((_task, _owner, value) => (saved = value)),
    };
    TestBed.configureTestingModule({
      imports: [DatagenComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const create = () => {
      const fixture = TestBed.createComponent(DatagenComponent);
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      const get = (selector: string) => root.querySelector<HTMLInputElement>(selector)!;
      const set = (selector: string, value: string) => {
        const field = get(selector);
        field.value = value;
        field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
        fixture.detectChanges();
      };
      const click = (selector: string) => {
        get(selector).click();
        fixture.detectChanges();
      };
      const preview = (filter: object = defaults, overrides: object = {}) => {
        const request = http.expectOne(api + 'preview');
        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual(filter);
        request.flush({ ...result, filter, expiresAt: '2026-03-09T03:50:00Z', ...overrides });
        fixture.detectChanges();
      };
      return { fixture, root, get, set, click, preview };
    };
    return { ...create(), create, auth, http };
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('presents the interpreted range, matching five-row sample and workbook semantics', () => {
    const { root, get, preview } = setup();
    expect(get('#download').disabled).toBeTrue();
    preview();
    expect(get('#sheetName').textContent).toContain('7 DPMs');
    expect(get('#sheetSummary').textContent).toContain('My drivers');
    for (const label of [
      '02/07/2026',
      '03/08/2026',
      '03/01/2026',
      '03/07/2026',
      '287',
      'Pending',
      'Not looked at',
      'Points include pending and denied DPMs. For current balances, download the User balances report.',
    ]) {
      expect(root.textContent?.replace(/\s+/g, ' ')).toContain(label);
    }
    expect(root.querySelectorAll('tbody tr').length).toBe(5);
    expect(get('th[aria-sort="descending"]').textContent).toContain('Created');
    expect(get('#filename').textContent).toContain(result.filename);
    const columns = get('details').textContent!;
    expect(columns.indexOf('Driver ID')).toBeGreaterThan(columns.indexOf('Created'));
    expect(columns).toContain('Submitter ID');
    expect(get('#download').disabled).toBeFalse();
  });

  it('invalidates All dates, keeps partial input on blur and restores only raw settings on return', () => {
    const { set, get, preview, fixture, auth, create, http } = setup();
    preview();
    set('#preset', 'ALL');
    preview({ ...defaults, range: 'ALL' }, { from: undefined, to: undefined });
    set('#preset', 'CUSTOM');
    set('#from', '02/01/20');
    get('#from').dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(get('#from').value).toBe('02/01/20');
    expect(get('#from').getAttribute('aria-invalid')).toBe('true');
    expect(get('#from-error').textContent).toContain(
      'Finish the From date or clear it to include earlier records.'
    );
    expect(get('#filename')).toBeNull();
    expect(get('table')).toBeNull();
    expect(get('#download').disabled).toBeTrue();
    http.expectNone(api + 'preview');
    fixture.destroy();
    expect(auth.rememberTask).toHaveBeenCalledWith(
      'exports',
      4,
      { ...custom, from: '02/01/20', to: '' },
      false
    );
    const next = create();
    expect(next.get('#from').value).toBe('02/01/20');
    expect(next.root.textContent).toContain('Restored your DPM report filters');
    next.click('#reviewSettings');
    expect(document.activeElement).toBe(next.get('#from'));
    next.set('#through', '2026-03-02');
    expect(next.get('#download').disabled).toBeTrue();
    next.set('#from', '');
    next.preview({ ...custom, to: '2026-03-02' }, { from: undefined, to: '2026-03-02' });
    next.set('#through', '');
    expect(next.get('#download').disabled).toBeTrue();
    next.set('#from', '02/29/2025');
    next.set('#from', '03/03/2026');
    next.preview({ ...custom, from: '2026-03-03' }, { from: '2026-03-03', to: undefined });
    next.set('#through', '03/02/2026');
    expect(next.root.textContent).toContain('From must be on or before Through');
    expect(next.get('#download').disabled).toBeTrue();
    next.set('#through', '03/03/2026');
    next.preview(
      { ...custom, from: '2026-03-03', to: '2026-03-03' },
      { from: '2026-03-03', to: '2026-03-03' }
    );
  });

  it('discards a delayed preview when a silent date edit invalidates or replaces its range', () => {
    const { get, set, preview } = setup();
    preview();
    set('#preset', 'CUSTOM');
    set('#from', '03/03/2026');
    get('#from').value = '03/03/20';
    preview({ ...custom, from: '2026-03-03' });
    expect(get('#filename')).toBeNull();
    expect(get('#download').disabled).toBeTrue();
    expect(get('#from-error').textContent).toContain('Finish the From date');
    set('#from', '03/03/2026');
    get('#from').value = '03/04/2026';
    preview({ ...custom, from: '2026-03-03' });
    expect(get('#filename')).toBeNull();
    preview({ ...custom, from: '2026-03-04' });
    expect(get('#download').disabled).toBeFalse();
  });

  it('reads the actual input before download, including a silent invalid edit', () => {
    const { get, set, preview, click } = setup();
    preview();
    set('#preset', 'CUSTOM');
    set('#from', '03/03/2026');
    preview({ ...custom, from: '2026-03-03' }, { from: '2026-03-03', to: undefined });
    get('#from').value = '03/03/20';
    click('#download');
    expect(document.activeElement).toBe(get('#from'));
    expect(get('table')).toBeNull();
    expect(get('#download').disabled).toBeTrue();
  });

  it('checks silent changes on blur and focuses the invalid bound on Enter without trapping Tab', () => {
    const { get, set, preview, fixture } = setup();
    preview();
    set('#preset', 'CUSTOM');
    set('#from', '12/25/2026');
    preview({ ...custom, from: '2026-12-25' }, { from: '2026-12-25', to: undefined });
    const through = get('#through');
    through.focus();
    through.value = '12/26/20';
    get('#from').focus();
    fixture.detectChanges();
    expect(document.activeElement).toBe(get('#from'));
    expect(get('#through-error').textContent).toContain('Finish the Through date');
    expect(get('#download').disabled).toBeTrue();
    get('#from').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(document.activeElement).toBe(through);
    set('#through', '');
    preview({ ...custom, from: '2026-12-25' }, { from: '2026-12-25', to: undefined });
  });

  it('supports keyboard calendar choices with service dates and cancels superseded previews', () => {
    const { get, set, preview, fixture, http } = setup();
    const initial = http.expectOne(api + 'preview');
    set('#basis', 'SERVICE');
    expect(initial.cancelled).toBeTrue();
    preview({ ...defaults, basis: 'SERVICE' });
    expect(get('th[aria-sort="descending"]').textContent).toContain('Service');
    set('#preset', 'CUSTOM');
    get('#from').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    const calendar = get('dialog[open]');
    expect(calendar).toBeTruthy();
    const day = document.activeElement!;
    day.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).not.toBe(day);
    (document.activeElement as HTMLButtonElement).click();
    fixture.detectChanges();
    const selected = http.expectOne(api + 'preview');
    expect(selected.request.body).toEqual({
      ...custom,
      basis: 'SERVICE',
      from: jasmine.stringMatching(/^\d{4}-\d\d-\d\d$/),
    });
  });

  it('removes date filters from balances and displays the Eastern snapshot, zero and unavailable points', () => {
    const { root, get, set, click, preview } = setup();
    preview();
    set('#preset', 'CUSTOM');
    set('#from', '01/03/20');
    click('#exportUsers');
    preview(
      { report: 'USERS' },
      {
        count: 3,
        scope: 'ALL',
        sample: [
          { name: 'Sam', manager: 'Kim', points: 0 },
          { name: 'Gil', points: 1 },
          { name: 'Dev' },
        ],
      }
    );
    expect(get('#from')).toBeNull();
    expect(get('#basis')).toBeNull();
    for (const label of [
      'All users',
      '3 users',
      '03/08/2026',
      '11:45:00 PM',
      'Eastern',
      'Kim',
      '0 pts',
      '+1 pt',
      'Unavailable',
    ])
      expect(root.textContent).toContain(label);
    expect(root.textContent).not.toContain('Not looked at');
    click('#exportDpm');
    expect(get('#from').value).toBe('01/03/20');
  });

  it('handles lost previews, filtered emptiness and forbidden responses without disclosing previous rows', () => {
    const { root, get, set, click, preview, http, fixture } = setup();
    http.expectOne(api + 'preview').error(new ProgressEvent('error'));
    fixture.detectChanges();
    click('#retryPreview');
    preview(defaults, { count: 0, sample: [] });
    expect(document.activeElement?.contains(get('#sheetName'))).toBeTrue();
    expect(document.activeElement).not.toBe(document.body);
    expect(get('#download').disabled).toBeTrue();
    click('#allDates');
    preview({ ...defaults, range: 'ALL' }, { from: undefined, to: undefined });
    expect(document.activeElement).toBe(get('#preset'));
    set('#basis', 'SERVICE');
    expect(get('table')).toBeNull();
    http.expectOne(api + 'preview').flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Driver 0');
    expect(get('#retryPreview')).toBeNull();
  });

  it('pins the download to the preview, blocks duplicate clicks and saves only workbook bytes', () => {
    const { preview, click, http, fixture, get } = setup();
    const save = spyOn(HTMLAnchorElement.prototype, 'click');
    preview();
    click('#download');
    expect(get('#download').disabled).toBeTrue();
    click('#download');
    const file = http.expectOne(api + 'download');
    expect(file.request.method).toBe('POST');
    expect(file.request.body).toEqual({ snapshotId: result.snapshotId, filter: defaults });
    expect(file.request.responseType).toBe('blob');
    file.flush(new Blob(['not a file'], { type: 'text/html' }));
    fixture.detectChanges();
    expect(save).not.toHaveBeenCalled();
    click('#download');
    http.expectOne(api + 'download').flush(new Blob(['workbook'], { type: mime }));
    expect(save).toHaveBeenCalledTimes(1);
    expect((save.calls.mostRecent().object as HTMLAnchorElement).download).toBe(result.filename);
  });

  it('discards stale workbooks and requires a fresh click for the replacement', () => {
    const { root, preview, get, click, http, fixture, set } = setup();
    preview();
    click('#download');
    http.expectOne(api + 'download').flush(null, { status: 409, statusText: 'Expired' });
    fixture.detectChanges();
    expect(get('table')).toBeNull();
    preview(defaults, { snapshotId: 'new-id' });
    expect(root.textContent).toContain('Review the updated preview');
    http.expectNone(api + 'download');
    click('#download');
    const pending = http.expectOne(api + 'download');
    expect(pending.request.body.snapshotId).toBe('new-id');
    set('#preset', 'LAST_MONTH');
    expect(pending.cancelled).toBeTrue();
    preview({ ...defaults, range: 'LAST_MONTH' });
    click('#download');
    http.expectOne(api + 'download').flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(get('table')).toBeNull();
    expect(get('#download')?.disabled ?? true).toBeTrue();
  });

  it('never saves a completed download after the authenticated account changes', () => {
    const { preview, click, http, auth, fixture, get } = setup();
    const save = spyOn(HTMLAnchorElement.prototype, 'click');
    preview();
    click('#download');
    auth.generation++;
    auth.userData.accountId++;
    http.expectOne(api + 'download').flush(new Blob(['workbook'], { type: mime }));
    fixture.detectChanges();
    expect(save).not.toHaveBeenCalled();
    expect(get('table')).toBeNull();
  });

  it('distinguishes temporary capacity from a report that exceeds export limits', () => {
    const { preview, click, get, http, fixture, root } = setup();
    http.expectOne(api + 'preview').flush(null, { status: 503, statusText: 'Busy' });
    fixture.detectChanges();
    expect(root.textContent).toContain('busy');
    click('#retryPreview');
    preview();
    click('#download');
    http.expectOne(api + 'download').flush(null, { status: 422, statusText: 'Too large' });
    fixture.detectChanges();
    expect(root.textContent).toContain('shorter date range');
    expect(get('#download').disabled).toBeTrue();
    expect(get('table')).toBeNull();
  });

  it('accepts a fresh preview despite an incorrect device clock', () => {
    const { preview, click, http } = setup();
    spyOn(Date, 'now').and.returnValue(Date.parse('2038-10-01T11:10:00Z'));
    preview();
    click('#download');
    http.expectOne(api + 'download');
  });

  it('rechecks expiry before requesting a file', () => {
    const clock = spyOn(performance, 'now').and.returnValue(100);
    const { preview, click, http, root } = setup();
    preview();
    clock.and.returnValue(300100);
    click('#download');
    http.expectNone(api + 'download');
    preview();
    expect(root.textContent).toContain('Review the updated preview');
  });
});
