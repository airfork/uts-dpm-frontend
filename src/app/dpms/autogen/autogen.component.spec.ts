import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { UserService } from '../../services/user.service';
import { AutogenComponent } from './autogen.component';

const url = environment.baseUrl + '/autogen';
const requests = url + '/requests';
const person = { id: 3, name: 'Ray Test' };
const mapping = {
  code: '14',
  color: 'Yellow',
  group: 'Merits',
  groupId: 1,
  type: 'Picked up',
  typeId: 3,
  points: 1,
};
const shift = {
  shiftId: 'ID',
  employeeId: 'ray',
  sourceName: 'Ray Test',
  startDate: '2026-12-25',
  endDate: '2026-12-25',
  description: 'OTR { Hi }',
  block: '[EB1]',
  start: '0600',
  end: '1000',
  location: 'OTR',
  notes: ' Hi ',
  mapping,
  issues: [],
  suggestions: [person],
};
const batch = {
  day: '2026-12-25',
  state: 'PREVIEW',
  company: 'uts',
  revision: 3,
  fingerprint: 'abc',
  rows: [shift, { ...shift, shiftId: 'ID2' }],
  excluded: { unpublished: 1, unmapped: 1, nonBlock: 1 },
  issues: [],
  mappings: [mapping],
};
const input = { batch, choices: [{ employeeId: 'ray', person }] };
const pending = { requestId: crypto.randomUUID(), status: 'REGISTERED', input };
const complete = {
  ...batch,
  state: 'COMPLETE',
  submittedAt: '2026-12-25T16:35:00Z',
  rows: batch.rows.map((row) => ({ ...row, person, suggestions: [] })),
};

describe('AutoGen daily review', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AutogenComponent>;
  let page: HTMLElement;
  let task: unknown;
  const role = { role: 'SUPERVISOR', accountId: 19 };
  beforeEach(() => {
    role.role = 'SUPERVISOR';
    task = undefined;
    TestBed.configureTestingModule({
      imports: [AutogenComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            userData: role,
            taskState: () => task,
            rememberTask: (_task: string, _owner: number, value: unknown) => (task = value),
          },
        },
        {
          provide: UserService,
          useValue: {
            getUserNames: () => of([{ id: 2, name: 'Alex M', distinguishingLabel: 'Account #2' }]),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function render() {
    fixture.detectChanges();
    return page.textContent!.replace(/\s+/g, ' ');
  }
  function open(data: object = batch, receipts: object[] = []) {
    fixture = TestBed.createComponent(AutogenComponent);
    page = fixture.nativeElement;
    render();
    http.expectOne(requests).flush(receipts);
    if (!receipts.length) http.expectOne(url + '/preview').flush(data);
    render();
  }
  function button(name: string) {
    const found = Array.from(page.querySelectorAll('button')).find(
      (b) => b.textContent!.trim() === name || b.getAttribute('aria-label') === name
    );
    if (!found) throw new Error('Missing ' + name + ' in ' + render());
    return found;
  }
  function click(name: string) {
    button(name).click();
    render();
  }
  function resolve() {
    click('Match Ray Test');
    click('Confirm Ray Test');
  }
  function send() {
    resolve();
    click('Review submission');
    expect(render()).toContain('3 excluded');
    click('Submit 2 DPMs for Dec 25');
    const register = http.expectOne(requests);
    expect(register.request.method).toBe('POST');
    expect(register.request.body.input).toEqual(input);
    return register;
  }
  it('never replaces a newer match with an old cancellation if acknowledgement was lost', () => {
    const corrected = { id: 2, name: 'Alex M', label: 'Account #2' };
    task = { review: { batch, choices: [{ employeeId: 'ray', person: corrected }], verify: [] } };
    const canceled = { ...pending, status: 'REJECTED', reason: 'CANCELED' };
    open(batch, [canceled]);
    http.expectOne(url + '/preview').flush(batch);
    render();
    http.expectOne(requests + '/' + pending.requestId + '/ack').flush(canceled);
    click('Review submission');
    expect(render()).toContain('Alex M · Account #2');
    click('Submit 2 DPMs for Dec 25');
    expect(http.expectOne(requests).request.body.input.choices).toEqual([
      { employeeId: 'ray', person: corrected },
    ]);
  });

  it('requires one explicit choice per employee and shows the committed snapshot without refetching', () => {
    open();
    expect(button('Review submission').disabled).toBeTrue();
    const register = send();
    const row = { ...pending, requestId: register.request.body.requestId };
    register.flush(row);
    http
      .expectOne(requests + '/' + row.requestId + '/execute')
      .flush({ ...row, status: 'APPLIED', result: complete });
    expect(render()).toContain('Batch submitted');
    expect(render()).toContain('11:35');
    http
      .expectOne(requests + '/' + row.requestId + '/ack')
      .flush({ ...row, status: 'APPLIED', result: complete });
  });
  it('preserves the original without executing an open request after reload', () => {
    open(batch, [pending]);
    expect(render()).toContain('Ray Test');
    click('Check status');
    http.expectOne(requests + '/' + pending.requestId).flush(pending);
    render();
    click('Cancel submission');
    http
      .expectOne(requests + '/' + pending.requestId + '/cancel')
      .flush({ ...pending, status: 'REJECTED', reason: 'CANCELED' });
    render();
    http
      .expectOne(requests + '/' + pending.requestId + '/ack')
      .flush({ ...pending, status: 'REJECTED', reason: 'CANCELED' });
    http.expectOne(url + '/preview').flush(batch);
    expect(render()).toContain('Review submission');
  });
  it('shows mapping removals even after the last mapping disappears', () => {
    open();
    const register = send();
    register.flush(null, { status: 412, statusText: 'Changed' });
    http.expectOne(url + '/preview').flush({ ...batch, revision: 4, mappings: [], rows: [] });
    expect(render()).toContain('No active mappings');
    expect(render()).toContain('Yellow');
    expect(render()).toContain('Picked up');
  });
  it('stops on changed time and requires recipient review after reassignment to a linked employee', () => {
    open();
    resolve();
    click('Refresh');
    http
      .expectOne(url + '/preview')
      .flush({ ...batch, rows: [{ ...shift, employeeId: 'another', start: '0630', person }] });
    expect(render()).toContain('0600 → 0630');
    expect(button('Review submission').disabled).toBeTrue();
  });
  it('restores choices on return without reopening the confirmation', () => {
    open();
    resolve();
    click('Review submission');
    fixture.destroy();
    open();
    expect(button('Review submission').disabled).toBeFalse();
    expect(page.querySelector('dialog')).toBeNull();
  });
  it('blocks malformed notes and unavailable proposals without hiding the row', () => {
    open({
      ...batch,
      rows: [
        {
          ...shift,
          person,
          description: 'OTR { bad',
          issues: ['Unclosed note'],
          mapping: { ...mapping, points: null },
        },
      ],
    });
    expect(render()).toContain('OTR { bad');
    expect(render()).toContain('Unavailable');
    expect(button('Review submission').disabled).toBeTrue();
  });
  it('refreshes an unavailable feed without treating it as empty', () => {
    fixture = TestBed.createComponent(AutogenComponent);
    page = fixture.nativeElement;
    render();
    http.expectOne(requests).flush([]);
    http.expectOne(url + '/preview').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(render()).toContain('WhenToWork unavailable');
    expect(render()).not.toContain('0 included');
    click('Refresh');
    http.expectOne(url + '/preview').flush(batch);
    expect(render()).toContain('2 included');
  });
  it('offers today after recovering a previous-day result without silently replacing it', () => {
    const applied = { ...pending, status: 'APPLIED', result: complete };
    open(batch, [applied]);
    http.expectOne(requests + '/' + pending.requestId + '/ack').flush(applied);
    expect(render()).toContain('Batch submitted');
    click('Today’s batch');
    http.expectOne(url + '/preview').flush({ ...batch, day: '2026-12-26' });
    expect(render()).toContain('Dec 26');
    expect(render()).not.toContain('Sent for review');
  });
  it('can finish canceling even after the original registration was lost', () => {
    open();
    const register = send();
    const row = { ...pending, requestId: register.request.body.requestId };
    register.error(new ProgressEvent('error'));
    expect(render()).toContain('Submission unconfirmed');
    click('Cancel submission');
    const repeated = http.expectOne(requests);
    expect(repeated.request.body).toEqual(register.request.body);
    repeated.flush(row);
    const canceled = { ...row, status: 'REJECTED', reason: 'CANCELED' };
    http.expectOne(requests + '/' + row.requestId + '/cancel').flush(canceled);
    render();
    http.expectOne(requests + '/' + row.requestId + '/ack').flush(canceled);
    http.expectOne(url + '/preview').flush(batch);
    expect(render()).toContain('Submission canceled');
  });
  it('retains a failed cancellation across a check and never offers a send', () => {
    open(batch, [pending]);
    click('Cancel submission');
    http
      .expectOne(requests + '/' + pending.requestId + '/cancel')
      .error(new ProgressEvent('error'));
    expect(render()).toContain('Cancellation unconfirmed');
    click('Check status');
    http.expectOne(requests + '/' + pending.requestId).flush(pending);
    expect(render()).toContain('Retry cancellation');
    expect(render()).not.toContain('Retry submission');
  });
  it('shows an unavailable historical snapshot without any review action', () => {
    open({ ...complete, state: 'LEGACY', rows: [], mappings: [] });
    expect(render()).toContain('Batch details are unavailable.');
    expect(render()).not.toContain('No active mappings');
    expect(render()).not.toContain('Review submission');
  });
  it('makes an unverifiable match an explicit blocker and allows later resolution', () => {
    open();
    click('Match Ray Test');
    click('Neither / can’t verify');
    expect(button('Review submission').disabled).toBeTrue();
    expect(render()).toContain('correct the roster');
    resolve();
    expect(button('Review submission').disabled).toBeFalse();
  });
  it('keeps unsent choices editable after feed failure during registration', () => {
    open();
    const register = send();
    register.flush(null, { status: 503, statusText: 'Feed unavailable' });
    expect(render()).toContain('WhenToWork unavailable');
    expect(render()).not.toContain('Submission unconfirmed');
    expect(button('Review submission').disabled).toBeTrue();
    click('Refresh');
    http.expectOne(url + '/preview').flush(batch);
    render();
    expect(button('Review submission').disabled).toBeFalse();
  });
  it('preserves the registered request through an outage during execute', () => {
    open();
    const register = send();
    const row = { ...pending, requestId: register.request.body.requestId };
    register.flush(row);
    http
      .expectOne(requests + '/' + row.requestId + '/execute')
      .flush(null, { status: 503, statusText: 'Feed unavailable' });
    expect(render()).toContain('WhenToWork unavailable');
    click('Retry submission');
    click('Submit 2 DPMs for Dec 25');
    http
      .expectOne(requests + '/' + row.requestId + '/execute')
      .flush({ ...row, status: 'APPLIED', result: complete });
    expect(render()).toContain('Batch submitted');
    http
      .expectOne(requests + '/' + row.requestId + '/ack')
      .flush({ ...row, status: 'APPLIED', result: complete });
  });
  it('removes unverified corrections after losing admin access', () => {
    const linked = { ...batch, rows: [{ ...shift, person }] };
    task = {
      review: {
        batch: linked,
        choices: [{ employeeId: 'ray', person: { id: 23, name: 'Other' } }],
        verify: [],
      },
      scroll: 0,
    };
    open(linked);
    expect(render()).not.toContain('Other');
    expect(button('Review submission').disabled).toBeTrue();
  });
  it('requires review when a previously searched account changes', () => {
    task = {
      review: {
        batch,
        choices: [{ employeeId: 'ray', person: { id: 3, name: 'Ray Former' } }],
        verify: [],
      },
      scroll: 0,
    };
    open();
    expect(render()).not.toContain('Ray Former');
    expect(button('Review submission').disabled).toBeTrue();
  });
  it('requires an explicit check instead of silently accepting an old link after a source rename', () => {
    role.role = 'ADMIN';
    const linked = { ...batch, rows: [{ ...shift, person }] };
    const correction = {
      employeeId: 'ray',
      person: { id: 2, name: 'Alex M', label: 'Account #2' },
    };
    task = { review: { batch: linked, choices: [correction], verify: [] }, scroll: 0 };
    open({ ...linked, rows: [{ ...shift, person, sourceName: 'Ray Former' }] });
    expect(button('Review submission').disabled).toBeTrue();
    click('Match Ray Former');
    click('Confirm Ray Test');
    expect(button('Review submission').disabled).toBeFalse();
  });
  it('keeps a manual correction through a directory outage and verifies it before submission', () => {
    role.role = 'ADMIN';
    const linked = { ...batch, rows: [{ ...shift, person }] };
    const correction = {
      employeeId: 'ray',
      person: { id: 2, name: 'Alex M', label: 'Account #2' },
    };
    task = { review: { batch: linked, choices: [correction], verify: [] }, scroll: 0 };
    open(linked);
    const names = spyOn(TestBed.inject(UserService), 'getUserNames');
    names.and.returnValue(throwError(() => new Error('Directory unavailable')));
    click('Refresh');
    http.expectOne(url + '/preview').flush(linked);
    expect(render()).toContain('Directory unavailable');
    expect(button('Review submission').disabled).toBeTrue();
    names.and.callThrough();
    click('Refresh');
    http.expectOne(url + '/preview').flush(linked);
    expect(render()).toContain('Alex M · Account #2');
    expect(button('Review submission').disabled).toBeFalse();
    click('Review submission');
    click('Submit 1 DPM for Dec 25');
    expect(http.expectOne(requests).request.body.input.choices).toEqual([correction]);
  });
  it('preserves a currently valid admin correction after a refresh and rechecks it on invalidation', () => {
    role.role = 'ADMIN';
    const linked = { ...batch, rows: [{ ...shift, person }] };
    const correction = {
      employeeId: 'ray',
      person: { id: 2, name: 'Alex M', label: 'Account #2' },
    };
    task = { review: { batch: linked, choices: [correction], verify: [] }, scroll: 0 };
    open(linked);
    expect(render()).toContain('Alex M · Account #2');
    click('Review submission');
    click('Submit 1 DPM for Dec 25');
    const register = http.expectOne(requests);
    expect(register.request.body.input.choices).toEqual([correction]);
    register.flush(null, { status: 400, statusText: 'Invalid selection' });
    http.expectOne(url + '/preview').flush(linked);
    expect(render()).not.toContain('Alex M');
    expect(button('Review submission').disabled).toBeTrue();
  });
  it('blocks retrying a registered correction after losing admin access', () => {
    const linked = { ...batch, rows: [{ ...shift, person }] };
    const correction = {
      employeeId: 'ray',
      person: { id: 2, name: 'Alex M', label: 'Account #2' },
    };
    open(linked, [{ ...pending, input: { batch: linked, choices: [correction] } }]);
    expect(render()).toContain('Only admins can correct a link');
    expect(render()).not.toContain('Retry submission');
    expect(button('Cancel submission').disabled).toBeFalse();
  });
  it('shows a competing batch separately from the rejected attempt', () => {
    open();
    const register = send();
    register.flush(null, { status: 412, statusText: 'Another batch' });
    http.expectOne(url + '/preview').flush(complete);
    expect(render()).toContain('Another batch was submitted.');
    expect(render()).toContain('Your submission was not applied.');
    expect(render()).not.toContain('Review submission');
  });
  it('does not execute a mismatched registration', () => {
    open();
    const register = send();
    register.flush({
      ...pending,
      requestId: register.request.body.requestId,
      input: { ...input, choices: [] },
    });
    expect(render()).toContain('Submission unconfirmed');
  });
});
