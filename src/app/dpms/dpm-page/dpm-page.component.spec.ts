import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideToastr } from 'ngx-toastr';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { DpmService } from '../../services/dpm.service';
import { UserService } from '../../services/user.service';
import { EASTERN_TODAY } from '../../ui/service-date/service-day';
import { EditDpmsComponent } from '../edit-dpms/edit-dpms.component';
import { DpmPageComponent } from './dpm-page.component';

@Component({ selector: 'app-edit-dpms', template: '' })
class CatalogStubComponent {}

describe('Manual entry', () => {
  const url = environment.baseUrl + '/dpms/manual/';
  const query = new BehaviorSubject(convertToParamMap({}));
  const input = {
    recipientId: 10,
    groupId: 2,
    groupRevision: 4,
    typeId: 8,
    typeRevision: 0,
    date: '2026-12-25',
    block: 'B15',
    location: 'OFF',
    startTime: '2315',
    endTime: '0130',
    notes: 'Original notes',
  };
  const receipt = {
    requestId: '445e0030-8f10-4960-880e-3ffbad0e3d51',
    input,
    driver: 'Alex Kim',
    distinguishingLabel: 'North',
    typeName: 'Late',
    groupName: 'Attendance',
    suggestion: -1,
    status: 'REGISTERED',
  };
  const drivers = [
    { id: 6, name: 'Alex Kim', distinguishingLabel: 'South' },
    { id: 10, name: 'Alex Kim', distinguishingLabel: 'North' },
  ];
  let fixture: ComponentFixture<DpmPageComponent>;
  let host: HTMLElement;
  let http: HttpTestingController;
  let today: string;
  let groupRevision: number;
  let draft: unknown;
  let state: unknown;
  let names: typeof drivers;
  let pendingNames: Subject<typeof drivers> | undefined;
  let role: string;
  beforeEach(() => {
    query.next(convertToParamMap({}));
    draft = state = undefined;
    today = input.date;
    groupRevision = 4;
    names = drivers;
    pendingNames = undefined;
    role = 'SUPERVISOR';
    const auth = {
      get userData() {
        return { accountId: 3, role };
      },
      get draft() {
        return draft;
      },
      saveDraft(owner: number, data: unknown) {
        expect(owner).toBe(3);
        draft = data;
      },
      taskState: () => state,
      rememberTask(key: string, owner: number, data: unknown) {
        expect(key).toBe('entry');
        expect(owner).toBe(3);
        state = data;
      },
    };
    TestBed.configureTestingModule({
      imports: [DpmPageComponent],
      providers: [
        provideToastr(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: EASTERN_TODAY, useValue: () => today },
        { provide: AuthService, useValue: auth },
        {
          provide: DpmService,
          useValue: {
            getDpmGroups: () =>
              of([
                {
                  id: 2,
                  groupName: 'Attendance',
                  active: true,
                  revision: groupRevision,
                  dpms: [
                    { id: 8, name: 'Late', points: -1, revision: 0, active: true },
                    { id: 9, name: 'Retired', points: 0, revision: 12, active: false },
                  ],
                },
              ]),
          },
        },
        { provide: UserService, useValue: { getUserNames: () => pendingNames ?? of(names) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: query,
            params: of({}),
            queryParams: of({}),
            snapshot: { params: {}, queryParams: {} },
          },
        },
      ],
    }).overrideComponent(DpmPageComponent, {
      remove: { imports: [EditDpmsComponent] },
      add: { imports: [CatalogStubComponent] },
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function mount(outstanding: object[] = []) {
    fixture = TestBed.createComponent(DpmPageComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(url + 'outstanding').flush(outstanding);
    fixture.detectChanges();
  }
  function el(selector: string) {
    return host.querySelector<HTMLInputElement>(selector)!;
  }
  function click(selector: string) {
    el(selector).click();
    fixture.detectChanges();
  }
  function press(label: string) {
    const button = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === label
    );
    expect(button).withContext(label).toBeDefined();
    button!.click();
    fixture.detectChanges();
  }
  function fill(id: string, value: string) {
    const field = el('#' + id);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }
  function complete() {
    click('#driver');
    click('#driver-option-10');
    click('#type');
    expect(el('#type-option-9')).toBeNull();
    click('#type-option-8');
    fill('block', input.block);
    fill('location', input.location);
    fill('startTime', '23:15');
    fill('endTime', '01:30');
    fill('notes', input.notes);
  }
  function send() {
    press('Send for review');
    const reg = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/register'));
    expect(reg.request.body).toEqual(input);
    const requestId = reg.request.url.split('/').slice(-2)[0];
    reg.flush({ ...receipt, requestId });
    const execute = http.expectOne(url + requestId + '/execute');
    expect(execute.request.body).toEqual({ override: false });
    return { requestId, execute };
  }

  it('leaves type unselected and rejects an exact name until an ID is chosen', () => {
    mount();
    expect(el('#type').value).toBe('');
    fill('driver', 'Alex Kim');
    press('Send for review');
    expect(document.activeElement).toBe(el('#driver'));
    expect(host.textContent).toContain('Choose a driver');
  });
  it('preserves IDs, label and overnight service date and acknowledges only on demand', () => {
    mount();
    complete();
    expect(el('#driver-choice').textContent).toContain('North');
    expect(el('#type-choice').textContent).toContain('−1 pt');
    expect(el('#startTime').value).toBe('2315');
    expect(el('#endTime').value).toBe('0130');
    today = '2026-12-26';
    window.dispatchEvent(new Event('focus'));
    const { requestId, execute } = send();
    expect(el('form')).toBeNull();
    execute.flush({ ...receipt, requestId, status: 'APPLIED', eventId: 50 });
    fixture.detectChanges();
    expect(host.textContent).toContain('Sent for review');
    expect(host.textContent).toContain('North');
    expect(host.textContent).toContain('B15');
    expect(draft).toBeUndefined();
    const ack = url + requestId + '/acknowledge';
    http.expectNone(ack);
    press('Acknowledge');
    http.expectOne(ack).flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Sent for review');
    expect(el('#date').value).toBe('12/26/2026');
  });
  it('rolls only an untouched default over at Eastern midnight', () => {
    mount();
    today = '2026-12-26';
    window.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(el('#date').value).toBe('12/26/2026');
    fill('notes', 'Keep this date');
    today = '2026-12-27';
    window.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(el('#date').value).toBe('12/26/2026');
  });
  it('restores valid IDs and revalidates identity and revisions on Undo', () => {
    draft = input;
    mount();
    expect(el('#driver-choice').textContent).toContain('North');
    expect(el('#type-choice').textContent).toContain('Attendance');
    press('Clear draft');
    expect(draft).toBeUndefined();
    expect(el('#notes').value).toBe('');
    groupRevision++;
    names = [drivers[0]];
    press('Undo');
    expect(el('#notes').value).toBe(input.notes);
    expect(el('#type-choice').hidden).toBeTrue();
    expect(el('#driver-choice').hidden).toBeTrue();
    expect(draft).toEqual(jasmine.objectContaining({ recipientId: null, typeId: null }));
  });
  it('rejects a stale catalog revision on restore and keeps the driver', () => {
    draft = { ...input, typeRevision: 1 };
    mount();
    expect(el('#driver-choice').textContent).toContain('North');
    expect(el('#type-choice').hidden).toBeTrue();
    expect(el('#block').value).toBe('B15');
  });
  it('returns a terminal rejection to editing with fresh choices', () => {
    mount();
    complete();
    const { requestId, execute } = send();
    execute.flush({ ...receipt, requestId, status: 'REJECTED', reason: 'STALE_TYPE' });
    fixture.detectChanges();
    expect(el('#notes').value).toBe(input.notes);
    expect(el('#type-choice').hidden).toBeTrue();
    expect(el('#driver-choice').textContent).toContain('North');
    expect(document.activeElement).toBe(el('#type'));
  });
  it('requires explicit duplicate override and does not expose an existing record', () => {
    mount();
    complete();
    const { requestId, execute } = send();
    execute.flush({ ...receipt, requestId, status: 'DUPLICATE' });
    fixture.detectChanges();
    expect(host.textContent).toContain('Possible duplicate');
    expect(el('#notes')).toBeNull();
    press('Submit anyway');
    const override = http.expectOne(url + requestId + '/execute');
    expect(override.request.body).toEqual({ override: true });
    override.flush({ ...receipt, requestId, status: 'APPLIED', eventId: 40 });
    fixture.detectChanges();
    expect(host.textContent).toContain('Sent for review');
  });
  it('requires terminal cancellation before returning the warning to editing', () => {
    mount([{ ...receipt, status: 'DUPLICATE' }]);
    press('Go back');
    expect(el('#notes')).toBeNull();
    http
      .expectOne(url + receipt.requestId + '/cancel')
      .flush({ ...receipt, status: 'REJECTED', reason: 'CANCELLED' });
    fixture.detectChanges();
    expect(el('#notes').value).toBe(input.notes);
  });
  it('keeps a lost send across remount and missing status, replaying only its frozen ID and input', () => {
    mount();
    complete();
    const { requestId, execute } = send();
    execute.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(host.textContent).toContain('Submission unconfirmed');
    fixture.destroy();
    mount();
    press('Check status');
    http.expectOne(url + requestId).flush(null, { status: 404, statusText: 'Missing' });
    fixture.detectChanges();
    expect(el('#notes')).toBeNull();
    press('Retry submission');
    const retry = http.expectOne(url + requestId + '/register');
    expect(retry.request.body).toEqual(input);
    retry.flush({ ...receipt, requestId, status: 'APPLIED', eventId: 40 });
    fixture.detectChanges();
    expect(host.textContent).toContain('Sent for review');
  });
  it('recovers a competing request without executing it or clearing the new draft', () => {
    mount();
    complete();
    press('Send for review');
    http
      .expectOne((r) => r.url.endsWith('/register'))
      .flush({ ...receipt, input: { ...input, notes: 'Earlier entry' } });
    fixture.detectChanges();
    expect(host.textContent).toContain('Earlier entry');
    expect(draft).toEqual(jasmine.objectContaining({ notes: input.notes }));
    http.expectNone(url + receipt.requestId + '/execute');
    press('Continue submission');
    http.expectOne(url + receipt.requestId + '/execute').flush({
      ...receipt,
      input: { ...input, notes: 'Earlier entry' },
      status: 'APPLIED',
      eventId: 60,
    });
    fixture.detectChanges();
    press('Acknowledge');
    http
      .expectOne(url + receipt.requestId + '/acknowledge')
      .flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(el('#notes').value).toBe(input.notes);
  });
  it('routes apparent repeats to the outstanding result but permits a different shift', () => {
    mount([receipt]);
    press('Start a different DPM');
    complete();
    press('Send for review');
    expect(el('#notes')).toBeNull();
    press('Return to draft');
    fill('endTime', '0230');
    press('Send for review');
    const reg = http.expectOne((r) => r.url.endsWith('/register'));
    expect(reg.request.body.endTime).toBe('0230');
    reg.error(new ProgressEvent('error'));
  });
  it('withdraws the editor without opening manual entry while admin access is interrupted', () => {
    role = 'ADMIN';
    mount();
    query.next(convertToParamMap({ tab: 'edit' }));
    fixture.detectChanges();
    expect(el('app-edit-dpms')).toBeTruthy();
    role = '';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(el('app-edit-dpms')).toBeNull();
    expect(el('app-new-dpm')).toBeNull();
    http.expectNone(url + 'outstanding');
  });
  it('limits the legacy editor link to an admin and preserves the draft on Back', () => {
    role = 'ADMIN';
    mount();
    fill('block', 'B11');
    query.next(convertToParamMap({ tab: 'edit' }));
    fixture.detectChanges();
    expect(el('app-edit-dpms')).toBeTruthy();
    query.next(convertToParamMap({}));
    fixture.detectChanges();
    http.match(url + 'outstanding').forEach((r) => r.flush([]));
    fixture.detectChanges();
    expect(el('#block').value).toBe('B11');
    expect(el('app-edit-dpms')).toBeNull();
  });

  it('keeps acknowledgement errors separate from a successful receipt and supports another try', () => {
    mount([{ ...receipt, status: 'APPLIED', eventId: 3 }]);
    press('Acknowledge');
    const ack = url + receipt.requestId + '/acknowledge';
    http.expectOne(ack).error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(host.textContent).toContain('Sent for review');
    expect(host.textContent).toContain('Try again');
    press('Acknowledge');
    http.expectOne(ack).flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(el('#notes')).toBeTruthy();
  });
  it('offers the newest outstanding send before an earlier cancelled request after reload', () => {
    mount([
      { ...receipt, status: 'REJECTED', reason: 'CANCELLED' },
      {
        ...receipt,
        requestId: 'eaab83e1-0bad-4e75-a7f6-2bda223ce414',
        status: 'APPLIED',
        eventId: 21,
      },
    ]);
    expect(host.textContent).toContain('Sent for review');
    expect(draft).toBeUndefined();
  });
  it('ignores a late directory response from before a rejected request was recovered', () => {
    const original = (pendingNames = new Subject<typeof drivers>());
    fixture = TestBed.createComponent(DpmPageComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
    pendingNames = undefined;
    http
      .expectOne(url + 'outstanding')
      .flush([{ ...receipt, status: 'REJECTED', reason: 'STALE_TYPE' }]);
    fixture.detectChanges();
    expect(draft).toBeUndefined();
    press('View submission');
    press('Edit DPM');
    expect(el('#driver-choice').textContent).toContain('North');
    original.next([drivers[0]]);
    original.complete();
    fixture.detectChanges();
    expect(el('#driver-choice').textContent).toContain('North');
  });
  it('isolates stale responses with an unknown result instead of offering acknowledgement', () => {
    mount();
    complete();
    const { requestId, execute } = send();
    execute.flush({ ...receipt, requestId, status: 'UNKNOWN' });
    fixture.detectChanges();
    expect(host.textContent).toContain('Submission unconfirmed');
    expect(host.textContent).not.toContain('Acknowledge');
  });
  it('preserves an unrelated draft while reconciling a lost request', () => {
    mount();
    complete();
    const { requestId, execute } = send();
    execute.error(new ProgressEvent('error'));
    fixture.detectChanges();
    press('Start a different DPM');
    fill('notes', 'Different draft');
    press('View submission');
    press('Check status');
    http
      .expectOne(url + requestId)
      .flush({ ...receipt, requestId, status: 'APPLIED', eventId: 51 });
    fixture.detectChanges();
    press('Acknowledge');
    http
      .expectOne(url + requestId + '/acknowledge')
      .flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(el('#notes').value).toBe('Different draft');
  });

  it('waits for the verified directory before showing a restored selection', () => {
    draft = input;
    pendingNames = new Subject<typeof drivers>();
    mount();
    expect(el('#driver')).toBeNull();
    expect(host.textContent).toContain('Checking drivers and DPM types');
    pendingNames.next(drivers);
    pendingNames.complete();
    fixture.detectChanges();
    expect(el('#driver-choice').textContent).toContain('North');
    expect(el('#driver-choice').matches(':disabled')).toBeFalse();
    expect(host.textContent).toContain('restored');
  });

  it('does not execute a registration with the right ID but different frozen input', () => {
    mount();
    complete();
    press('Send for review');
    const reg = http.expectOne((r) => r.url.endsWith('/register'));
    const requestId = reg.request.url.split('/').slice(-2)[0];
    reg.flush({ ...receipt, requestId, input: { ...input, notes: 'Changed' } });
    fixture.detectChanges();
    http.expectNone(url + requestId + '/execute');
    expect(host.textContent).toContain('Submission unconfirmed');
    expect(host.textContent).toContain(input.notes);
  });

  it('retains cancellation intent after a lost response, remount and unresolved status check', () => {
    mount([receipt]);
    press('Go back');
    const cancel = url + receipt.requestId + '/cancel';
    http.expectOne(cancel).error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(host.textContent).toContain('Retry cancellation');
    expect(host.textContent).not.toContain('Retry submission');
    fixture.destroy();
    mount([receipt]);
    press('Check status');
    http.expectOne(url + receipt.requestId).flush(receipt);
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Continue submission');
    press('Retry cancellation');
    http.expectOne(cancel).flush({ ...receipt, status: 'REJECTED', reason: 'CANCELLED' });
    fixture.detectChanges();
    expect(el('#notes').value).toBe(input.notes);
    http.expectNone(url + receipt.requestId + '/execute');
  });

  it('shows outstanding statuses without replacing a separate unsent draft', () => {
    draft = { notes: 'Unrelated' };
    mount([{ ...receipt, status: 'APPLIED', eventId: 2 }]);
    expect(host.textContent).toContain('Sent for review');
    expect(el('#notes').value).toBe('Unrelated');
  });

  it('does not confirm a malformed success or lose the original payload', () => {
    mount();
    complete();
    const { requestId, execute } = send();
    execute.flush({ ...receipt, requestId, status: 'APPLIED', input: {} });
    fixture.detectChanges();
    expect(host.textContent).toContain('Submission unconfirmed');
    expect(host.textContent).toContain(input.notes);
    expect(host.textContent).not.toContain('Sent for review');
  });

  it('keeps the receipt until the acknowledgement endpoint confirms with 204', () => {
    mount([{ ...receipt, status: 'APPLIED', eventId: 21 }]);
    press('Acknowledge');
    http
      .expectOne(url + receipt.requestId + '/acknowledge')
      .flush({ error: 'unexpected response' });
    fixture.detectChanges();
    expect(host.textContent).toContain('Sent for review');
    expect(host.textContent).toContain('Try again');
  });

  it('does not attribute another request’s execute result to this submission', () => {
    mount();
    complete();
    const { execute } = send();
    execute.flush({ ...receipt, status: 'APPLIED', eventId: 42 });
    fixture.detectChanges();
    expect(host.textContent).toContain('Submission unconfirmed');
    expect(host.textContent).not.toContain('Sent for review');
  });
});
