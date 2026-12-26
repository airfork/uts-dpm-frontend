import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { BalanceComponent } from './balance.component';

const api = environment.baseUrl + '/balances/';
const id = '748712f1-979e-4327-adf8-97482a29582f';
const profile = { firstname: 'Pat', lastname: 'Lee', revision: 3, points: 4, fullTime: false };
const target = { recipientId: 2, accountRevision: 3 };
const adjustment = { ...target, kind: 'ADJUST', delta: -51, reason: 'Lost credit' };
const preview = { name: 'Pat Lee · Account #2', before: 4, delta: -51, after: -47, pending: 1 };
const saved = { input: adjustment, requestId: id, status: 'REGISTERED', preview };
const applied = { ...saved, status: 'APPLIED', resolvedAt: '2026-04-05T02:00:00Z' };

describe('Admin balances', () => {
  let fixture: ComponentFixture<BalanceComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let task: unknown;
  const user = signal({ accountId: 1, role: 'ADMIN' });
  let changed: jasmine.Spy;
  let accessLost: jasmine.Spy;
  beforeEach(() => {
    task = undefined;
    user.set({ accountId: 1, role: 'ADMIN' });
    TestBed.configureTestingModule({
      providers: [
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
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function mount(info = true) {
    fixture = TestBed.createComponent(BalanceComponent);
    root = fixture.nativeElement;
    fixture.componentRef.setInput('personId', 2);
    fixture.componentRef.setInput('profile', profile);
    fixture.componentRef.setInput('info', info);
    fixture.componentRef.setInput('context', info ? 'info:' : 'dpms:57');
    fixture.componentInstance.changed.subscribe((changed = jasmine.createSpy()));
    fixture.componentInstance.accessLost.subscribe((accessLost = jasmine.createSpy()));
    fixture.detectChanges();
  }
  function load(outstanding: object[] = [], changes: object[] = []) {
    http.expectOne(api + 'people/2').flush({ outstanding, changes });
    fixture.detectChanges();
  }
  const button = (name: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === name)!;
  const text = () => root.textContent!.replace(/\s+/g, ' ');
  function click(label: string) {
    button(label).click();
    fixture.detectChanges();
  }
  function type(selector: string, value: string) {
    const field = root.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }
  function registration() {
    const req = http.expectOne((r) => r.url.endsWith('/register'));
    const requestId = req.request.url.split('/').slice(-2)[0];
    return { req, requestId, path: api + requestId };
  }
  function adjust() {
    click('Adjust balance');
    type('input', '−51');
    type('textarea', ' Lost credit ');
    click('Review change');
    return registration();
  }

  it('shows a reset even if the previous balance was already zero', () => {
    mount();
    load(
      [],
      [
        {
          kind: 'RESET',
          actorId: 4,
          requestId: 'job',
          before: 0,
          after: 0,
          delta: 0,
          hidden: 3,
          closed: 0,
          occurredAt: applied.resolvedAt,
        },
      ]
    );
    expect(text()).toContain('Part-time balance reset');
    expect(text()).toContain('3 hidden');
  });

  it('reviews a signed correction with trimmed reason, commits once, and shows dated administrative history', () => {
    mount();
    load();
    expect(text()).toContain('+4 pts');
    const { req, requestId, path } = adjust();
    expect(req.request.body).toEqual(adjustment);
    req.flush({ ...saved, requestId });
    fixture.detectChanges();
    expect(text()).toContain(preview.name);
    expect(text()).toContain('−47 pts');
    const confirm = button('Confirm adjustment');
    confirm.click();
    confirm.click();
    http.expectOne(path + '/execute').flush({ ...applied, requestId });
    fixture.detectChanges();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Adjustment applied');
    click('Done');
    http.expectOne(path + '/acknowledge').flush(null);
    load(
      [],
      [
        {
          ...preview,
          kind: 'ADJUST',
          requestId,
          reason: 'Lost credit',
          actorId: 9,
          closed: 0,
          occurredAt: applied.resolvedAt,
        },
      ]
    );
    expect(text()).toContain('Apr 4, 2026');
    expect(text()).toContain('Lost credit');
    expect(text()).toContain('#9');
    expect(document.activeElement).toBe(button('Adjust balance'));
  });

  it('rejects invalid deltas or reasons, restores a draft for the same person and accepts a whole correction above 50', () => {
    mount();
    load();
    click('Adjust balance');
    for (const value of ['', '0', '-0', '2.4', '3e2', '+65536', '-65536']) {
      type('input', value);
      click('Review change');
      expect(document.activeElement).toBe(root.querySelector('input'));
    }
    type('input', '+51');
    type('textarea', '  ');
    click('Review change');
    expect(document.activeElement).toBe(root.querySelector('textarea'));
    type('textarea', 'Credit');
    fixture.destroy();
    mount();
    load();
    click('Review change');
    expect(registration().req.request.body).toEqual({ ...adjustment, delta: 51, reason: 'Credit' });
  });

  it('shows employment consequences and requires explicit confirmation in both directions', () => {
    mount();
    load();
    click('Change employment');
    let { req, requestId } = registration();
    const input = { ...target, kind: 'FULL_TIME' };
    expect(req.request.body).toEqual(input);
    req.flush({ ...saved, input, requestId, preview: { ...preview, delta: -4, after: 0 } });
    fixture.detectChanges();
    expect(text()).toContain('1 pending');
    expect(text()).toContain('0 pts');
    expect(text()).toContain('revers');
    expect(button('Confirm full-time')).toBeDefined();
    click('Cancel');
    http
      .expectOne(api + requestId + '/cancel')
      .flush({ input, requestId, status: 'REJECTED', rejection: 'CANCELED' });
    fixture.detectChanges();
    click('Done');
    http.expectOne(api + requestId + '/acknowledge').flush(null);
    fixture.componentRef.setInput('profile', { ...profile, fullTime: true });
    load();
    click('Change employment');
    ({ req, requestId } = registration());
    expect(req.request.body).toEqual({ ...target, kind: 'PART_TIME' });
    req.flush({
      ...saved,
      input: req.request.body,
      requestId,
      preview: { ...preview, delta: 0, after: 4 },
    });
    fixture.detectChanges();
    expect(button('Confirm part-time')).toBeDefined();
  });

  it('pins the approved record, preserves extreme points and withdraws a confirmation after navigation', () => {
    mount(false);
    load();
    const input = { ...target, kind: 'REVERSE' as const, eventId: 57, eventRevision: 5 };
    fixture.componentInstance.reverse(input);
    fixture.componentInstance.reverse({ ...input, eventId: 58 });
    const { req, requestId } = registration();
    expect(req.request.body).toEqual(input);
    req.flush({
      ...saved,
      input,
      requestId,
      preview: {
        name: preview.name,
        before: -1,
        delta: 32768,
        after: 32767,
        pending: 0,
        event: { id: 57, date: '2012-05-01', block: '6', typeName: 'Late', points: -32768 },
      },
    });
    fixture.detectChanges();
    for (const detail of ['Late', '−32768 pts', '+32768 pts', '+32767 pts', 'DPM-57', 'email'])
      expect(text()).toContain(detail);
    const confirm = button('Confirm reversal');
    const repeat = new KeyboardEvent('keydown', {
      key: 'Enter',
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    confirm.dispatchEvent(repeat);
    expect(repeat.defaultPrevented).toBeTrue();
    confirm.dispatchEvent(new MouseEvent('click', { detail: 2 }));
    fixture.componentRef.setInput('context', 'dpms:59');
    fixture.detectChanges();
    expect(button('Confirm reversal')).toBeUndefined();
    expect(button('Review again')).toBeDefined();
  });

  it('drops even a late registration confirmation after leaving and returning to the same tab', () => {
    mount();
    load();
    const { req, requestId } = adjust();
    for (const context of ['dpms:1', 'info:']) {
      fixture.componentRef.setInput('context', context);
      fixture.detectChanges();
    }
    req.flush({ ...saved, requestId });
    fixture.detectChanges();
    expect(button('Confirm adjustment')).toBeUndefined();
    expect(button('Review again')).toBeDefined();
  });

  it('replays only a missing registration with its original request ID and input after navigation', () => {
    mount();
    load();
    const { req, path, requestId } = adjust();
    req.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain(requestId);
    fixture.destroy();
    mount();
    load();
    click('Check status');
    http.expectOne(path).flush(null, { status: 404, statusText: 'Missing' });
    fixture.detectChanges();
    click('Retry registration');
    const replay = http.expectOne(path + '/register');
    expect(replay.request.body).toEqual(adjustment);
    replay.flush({ ...saved, requestId });
    fixture.detectChanges();
    expect(button('Confirm adjustment')).toBeUndefined();
    expect(button('Review again')).toBeDefined();
  });

  for (const action of ['execute', 'cancel']) {
    it(
      'reconciles a lost ' + action + ' reply and never treats missing status as a new request',
      () => {
        mount();
        load([saved]);
        expect(button('Confirm adjustment')).toBeUndefined();
        click('Review again');
        click(action === 'execute' ? 'Confirm adjustment' : 'Cancel');
        http.expectOne(api + id + '/' + action).error(new ProgressEvent('error'));
        fixture.detectChanges();
        click('Check status');
        http.expectOne(api + id).flush(null, { status: 404, statusText: 'Missing' });
        fixture.detectChanges();
        expect(button('Retry registration')).toBeUndefined();
        click('Check status');
        http.expectOne(api + id).flush(applied);
        fixture.detectChanges();
        expect(changed).toHaveBeenCalled();
        click('Done');
        http.expectOne(api + id + '/acknowledge').error(new ProgressEvent('error'));
        fixture.detectChanges();
        expect(button('Done')).toBeDefined();
        expect(button('Adjust balance')).toBeUndefined();
      }
    );
  }

  it('recovers committed work on a clean reload without executing it again', () => {
    mount(false);
    load([applied]);
    expect(text()).toContain('Adjustment applied');
    expect(button('Done')).toBeDefined();
    expect(button('Confirm adjustment')).toBeUndefined();
  });

  it('recovers the original server reference on conflict and refuses a mismatched echo', () => {
    mount();
    load();
    const { req } = adjust();
    req.flush(null, { status: 409, statusText: 'Conflict' });
    load([saved]);
    expect(text()).toContain(id);
    click('Review again');
    click('Confirm adjustment');
    http.expectOne(api + id + '/execute').flush({ ...applied, input: { ...adjustment, delta: 4 } });
    fixture.detectChanges();
    expect(changed).not.toHaveBeenCalled();
    expect(button('Check status')).toBeDefined();
  });

  it('requires a new registration using the refreshed revision after a stale adjustment', () => {
    mount();
    load([saved]);
    click('Review again');
    click('Confirm adjustment');
    http
      .expectOne(api + id + '/execute')
      .flush({ ...saved, status: 'REJECTED', rejection: 'STALE_REVIEW' });
    fixture.detectChanges();
    expect(changed).toHaveBeenCalled();
    fixture.componentRef.setInput('profile', { ...profile, revision: 6, points: 6 });
    fixture.detectChanges();
    click('Done');
    http.expectOne(api + id + '/acknowledge').flush(null);
    load();
    click('Review change');
    const { req, requestId } = registration();
    expect(requestId).not.toBe(id);
    expect(req.request.body).toEqual({ ...adjustment, accountRevision: 6 });
  });

  it('fails closed on malformed impact and withdraws private receipt details when access is lost', () => {
    mount();
    load([{ ...saved, preview: undefined }]);
    expect(button('Review again')).toBeUndefined();
    click('Retry');
    load([saved]);
    click('Review again');
    click('Confirm adjustment');
    http.expectOne(api + id + '/execute').flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(accessLost).toHaveBeenCalled();
    expect(text()).not.toContain(preview.name);
  });

  it('conceals outstanding work on an account switch', () => {
    mount();
    load([saved]);
    user.set({ accountId: 9, role: 'ADMIN' });
    fixture.detectChanges();
    expect(text()).not.toContain('Lost credit');
  });
  it('keeps the frozen impact while uncertain and refuses a changed preview for the same request', () => {
    mount();
    load([saved]);
    click('Review again');
    click('Confirm adjustment');
    http.expectOne(api + id + '/execute').error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain(preview.name);
    expect(text()).toContain('−47 pts');
    click('Check status');
    http.expectOne(api + id).flush({ ...saved, preview: { ...preview, before: 5, after: -46 } });
    fixture.detectChanges();
    expect(button('Review again')).toBeUndefined();
    expect(button('Check status')).toBeDefined();
  });

  it('restores the adjustment for correction when the service refuses its input', () => {
    mount();
    load();
    const { req } = adjust();
    req.flush(null, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(root.querySelector('textarea')?.value).toBe(adjustment.reason);
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('reason');
    expect(button('Retry registration')).toBeUndefined();
  });

  it('focuses the corrected DPM disclosure after Done', () => {
    const disclosure = document.createElement('button');
    const history = document.createElement('div');
    history.id = 'history';
    disclosure.setAttribute('aria-controls', 'ledger-87-57');
    disclosure.setAttribute('aria-expanded', 'true');
    history.append(disclosure);
    document.body.append(history);
    try {
      mount(false);
      fixture.componentRef.setInput('context', 'dpms:["57"]');
      load([
        {
          ...applied,
          input: { ...target, kind: 'REVERSE', eventId: 57, eventRevision: 1 },
          preview: {
            ...preview,
            delta: 0,
            after: 4,
            event: { id: 57, date: '2012-05-01', typeName: 'Late', block: '6', points: 0 },
          },
        },
      ]);
      click('Done');
      http.expectOne(api + id + '/acknowledge').flush(null);
      load();
      expect(document.activeElement).toBe(disclosure);
    } finally {
      history.remove();
    }
  });

  it('requires fresh review after a restored page and shows no history for another recipient', () => {
    mount();
    load([saved]);
    click('Review again');
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    load([saved]);
    expect(button('Confirm adjustment')).toBeUndefined();
    expect(button('Review again')).toBeDefined();
    fixture.componentRef.setInput('personId', 3);
    fixture.detectChanges();
    http.expectOne(api + 'people/3').flush({ outstanding: [], changes: [] });
    fixture.detectChanges();
    expect(text()).not.toContain('Lost credit');
    expect(button('Adjust balance')).toBeDefined();
  });

  it('accepts the full representable range and suppresses a malformed action', () => {
    mount();
    load();
    click('Adjust balance');
    type('input', '-65535');
    type('textarea', 'Credit');
    click('Review change');
    const { req, requestId } = registration();
    expect(req.request.body.delta).toBe(-65535);
    req.flush({
      ...saved,
      requestId,
      input: req.request.body,
      preview: { ...preview, before: 32767, delta: -65535, after: -32768 },
    });
    fixture.detectChanges();
    expect(button('Confirm adjustment')).toBeDefined();
    fixture.destroy();
    mount();
    load([{ ...saved, preview: { ...preview, name: 1234 } }]);
    expect(button('Review again')).toBeUndefined();
  });
  it('refreshes the profile for an applied change discovered after a competing registration', () => {
    mount();
    load();
    const { req } = adjust();
    req.flush(null, { status: 409, statusText: 'Conflict' });
    load([applied]);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(root.querySelector('#balance-review'));
    fixture.componentRef.setInput('profile', { ...profile, revision: 4, points: -47 });
    fixture.detectChanges();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('refreshes a stale recovered adjustment and preserves the draft while the profile is outdated', () => {
    mount();
    load([{ ...saved, status: 'REJECTED', rejection: 'STALE_REVIEW' }]);
    expect(changed).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('outdated', true);
    fixture.detectChanges();
    click('Done');
    http.expectOne(api + id + '/acknowledge').flush(null);
    load();
    expect(text()).not.toContain('+4 pts');
    expect(root.querySelector('textarea')?.value).toBe(adjustment.reason);
    expect(button('Review change').disabled).toBeTrue();
    fixture.componentRef.setInput('profile', { ...profile, revision: 5, points: 9 });
    fixture.componentRef.setInput('outdated', false);
    fixture.detectChanges();
    expect(button('Review change').disabled).toBeFalse();
    expect(text()).toContain('+9 pts');
  });

  it('conceals stale profile actions after Done until the refreshed balance arrives', () => {
    mount();
    load([applied]);
    fixture.componentRef.setInput('outdated', true);
    fixture.detectChanges();
    click('Done');
    http.expectOne(api + id + '/acknowledge').flush(null);
    load();
    expect(fixture.componentInstance.receiptOpen()).toBeFalse();
    expect(text()).not.toContain('+4 pts');
    expect(button('Adjust balance')).toBeUndefined();
    expect(button('Change employment')).toBeUndefined();
    fixture.componentRef.setInput('outdated', false);
    fixture.detectChanges();
    expect(button('Adjust balance')).toBeDefined();
  });

  it('focuses a restored review without activating it', () => {
    mount(false);
    load([saved]);
    expect(fixture.componentInstance.receiptOpen()).toBeTrue();
    expect(document.activeElement).toBe(root.querySelector('#balance-review'));
    expect(button('Confirm adjustment')).toBeUndefined();
    expect(changed).not.toHaveBeenCalled();
  });

  for (const step of ['state', 'registration', 'retry']) {
    it('withdraws access for a missing recipient at ' + step, () => {
      mount();
      const missing = { status: 404, statusText: 'Not Found' };
      if (step === 'state') http.expectOne(api + 'people/2').flush(null, missing);
      else {
        load();
        const { req, path } = adjust();
        if (step === 'registration') req.flush(null, missing);
        else {
          req.error(new ProgressEvent('error'));
          fixture.detectChanges();
          click('Check status');
          http.expectOne(path).flush(null, missing);
          fixture.detectChanges();
          expect(accessLost).not.toHaveBeenCalled();
          click('Retry registration');
          http.expectOne(path + '/register').flush(null, missing);
        }
      }
      fixture.detectChanges();
      expect(accessLost).toHaveBeenCalledTimes(1);
      expect(text().trim()).toBe('');
    });
  }
});
