import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { ApprovalsComponent } from './approvals.component';

const api = environment.baseUrl + '/dpms';
const now = '2026-12-25T23:00:00Z';
function pending(id: number) {
  return {
    id,
    recipientId: id + 10,
    driver: 'Alex Kim',
    distinguishingLabel: 'Crew ' + id,
    typeName: 'Off route',
    groupName: 'Safety',
    source: 'AutoGen',
    authorName: 'Dana Miller',
    date: '2026-12-14',
    startTime: '2315',
    endTime: '0130',
    block: 'B' + id,
    location: 'HQ',
    notes: 'Overnight',
    createdAt: '2026-12-15T03:00:00Z',
    suggestion: -1,
    points: -1,
    balance: 4,
    eventRevision: 3,
    accountRevision: 7,
    assignedToMe: id % 2 === 0,
    agedOut: false,
  };
}

describe('Approval queue', () => {
  let fixture: ComponentFixture<ApprovalsComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let route: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let task: unknown;
  let auth: {
    userData: { accountId: number; role: string };
    taskState: () => unknown;
    rememberTask: jasmine.Spy;
  };

  beforeEach(() => {
    task = undefined;
    auth = {
      userData: { accountId: 17, role: 'ADMIN' },
      taskState: () => task,
      rememberTask: jasmine.createSpy().and.callFake((_key, _owner, value) => (task = value)),
    };
    route = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: ActivatedRoute, useValue: { queryParamMap: route } },
        {
          provide: Router,
          useValue: {
            navigate: (_commands: unknown, options: { queryParams: { dpm?: number } }) => {
              route.next(
                convertToParamMap(
                  options.queryParams.dpm ? { dpm: String(options.queryParams.dpm) } : {}
                )
              );
              return Promise.resolve(true);
            },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  let serverRows: object[];
  function render(rows: object[] = [pending(1)], receipts: object[] = []) {
    fixture = TestBed.createComponent(ApprovalsComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
    refresh(rows, receipts);
  }

  function refresh(rows: object[], receipts: object[] = []) {
    serverRows = rows;
    http.expectOne(api + '/decisions/outstanding').flush(receipts);
    http.expectOne(api + '/queue').flush({ now, rows });
    fixture.detectChanges();
  }

  const content = (selector = '') =>
    (selector ? root.querySelector(selector) : root)?.textContent?.replace(/\s+/g, ' ').trim();
  const button = (name: string) =>
    Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name
    )!;
  function click(name: string) {
    button(name).click();
    fixture.detectChanges();
  }
  function open(id: number, receipts: object[] = []) {
    root.querySelector<HTMLButtonElement>('[data-dpm-id="' + id + '"]')!.click();
    fixture.detectChanges();
    refresh(serverRows, receipts);
  }
  function input(id: string, text: string) {
    const field = root.querySelector<HTMLInputElement>('#' + id)!;
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }
  function registered() {
    const req = http.expectOne((r) => r.url.endsWith('/register'));
    const requestId = req.request.url.split('/').slice(-2)[0];
    const receipt = {
      requestId,
      action: req.request.body,
      status: 'REGISTERED',
      snapshot: pending(req.request.body.eventId),
    };
    req.flush(receipt);
    const path = api + '/decisions/' + requestId;
    return { receipt, path, execute: http.expectOne(path + '/execute') };
  }

  it('searches before paging and keeps the full count when filtering assignments', () => {
    render(Array.from({ length: 23 }, (_, i) => pending(i + 1)));
    expect(root.querySelectorAll('[data-dpm-id]').length).toBe(10);
    click('Assigned to me');
    expect(content()).toContain('11 matching of 23 pending');
    input('review-search', 'b22');
    expect(content()).toContain('1 matching of 23 pending');
    open(22);
    expect(content('[data-testid="review-detail"]')).toContain('Crew 22');
    expect(content()).toContain('Submitted by Dana Miller via AutoGen');
  });

  it('registers unchanged once, waits for execution, then focuses the next survivor and acknowledges explicitly', () => {
    render([pending(1), pending(2)]);
    open(1);
    expect(content()).toContain('+4 → +3 pts');
    const approve = button('Approve −1 pt');
    approve.click();
    approve.click();
    fixture.detectChanges();
    const { receipt, path, execute } = registered();
    expect(receipt.action).toEqual({
      eventId: 1,
      recipientId: 11,
      eventRevision: 3,
      accountRevision: 7,
      agedOut: false,
      decision: 'APPROVE',
    });
    expect(content('[data-testid="review-detail"]')).toContain('Crew 1');
    execute.flush({
      ...receipt,
      status: 'APPLIED',
      balanceAfter: 3,
      finalPoints: -1,
      outcome: 'APPROVED',
    });
    refresh(
      [pending(2)],
      [{ ...receipt, status: 'APPLIED', balanceAfter: 3, finalPoints: -1, outcome: 'APPROVED' }]
    );
    expect(content('[data-testid="review-detail"]')).toContain('Crew 2');
    expect(content('[data-testid="decision-receipt"]')).toContain('Approved');
    click('Acknowledge');
    http.expectOne(path + '/acknowledge').flush(null);
    fixture.detectChanges();
    expect(content('[data-testid="decision-receipt"]')).toBeUndefined();
  });

  it('keeps an edit on cancel, discards it only on denial and does not serialize a proposed amount', () => {
    render();
    open(1);
    click('Edit points');
    input('review-points', '+2');
    click('Deny');
    expect(content('dialog')).toContain('Crew 1');
    expect(content('dialog')).toContain('+2 pts');
    expect(content('dialog')).toContain('discard');
    click('Cancel');
    expect(button('Approve +2 pts')).toBeDefined();
    click('Deny');
    click('Confirm denial');
    const { receipt, execute } = registered();
    expect(receipt.action.decision).toBe('DENY');
    expect(receipt.action.proposedPoints).toBeUndefined();
    execute.flush({ ...receipt, status: 'APPLIED', balanceAfter: 4, outcome: 'DENIED' });
    refresh([], [{ ...receipt, status: 'APPLIED', balanceAfter: 4, outcome: 'DENIED' }]);
    expect(content()).toContain('Denied');
    expect(content()).toContain('No pending DPMs');
  });

  it('keeps a denial open until outstanding decisions finish refreshing after the queue', () => {
    render();
    open(1);
    click('Deny');
    click('Refresh');
    http.expectOne(api + '/queue').flush({ now, rows: serverRows });
    fixture.detectChanges();
    expect(button('Confirm denial').disabled).toBeTrue();
    button('Confirm denial').dispatchEvent(new MouseEvent('click'));
    fixture.detectChanges();
    expect(content('dialog')).toContain('Crew 1');
    http.expectNone((r) => r.url.endsWith('/register'));
    http.expectOne(api + '/decisions/outstanding').flush([]);
    fixture.detectChanges();
    click('Confirm denial');
    const { receipt, execute } = registered();
    expect(receipt.action.decision).toBe('DENY');
    execute.flush({ ...receipt, status: 'APPLIED', balanceAfter: 4, outcome: 'DENIED' });
    refresh([]);
  });

  it('explains a competing registration and lets the reviewer cancel an adjusted approval', () => {
    render();
    open(1);
    click('Edit points');
    input('review-points', '2');
    click('Approve +2 pts');
    click('Refresh');
    refresh(serverRows, [earlier]);
    expect(button('Confirm approval').disabled).toBeTrue();
    expect(content('dialog')).toContain('Check status');
    click('Cancel');
    expect(content('dialog')).toBeUndefined();
    expect(content('[data-testid="decision-receipt"]')).toContain('Unconfirmed denial');
  });

  it('requires a fresh review of an adjusted zero after a stale balance', () => {
    render();
    open(1);
    click('Edit points');
    input('review-points', '51');
    expect(button('Approve').disabled).toBeTrue();
    input('review-points', '0');
    click('Approve 0 pts');
    expect(content('dialog')).toContain('+4 → +4 pts');
    click('Confirm approval');
    const { receipt, execute } = registered();
    expect(receipt.action.proposedPoints).toBe(0);
    execute.flush({ ...receipt, status: 'REJECTED', reason: 'STALE_BALANCE' });
    refresh([{ ...pending(1), balance: 9, accountRevision: 8 }]);
    expect(content()).toContain('+9 → +9 pts');
    expect(content()).toContain('Review');
    expect(content()).toContain('Edited');
  });

  it('requires confirmation for unknown legacy suggestions, even outside the new range', () => {
    render([{ ...pending(1), suggestion: null, points: -62, agedOut: true }]);
    open(1);
    click('Approve −62 pts');
    expect(content('dialog')).toContain('Unavailable');
    expect(content('dialog')).toContain('recent history');
    expect(content('dialog')).toContain('+4 → −58 pts');
  });

  it('withdraws both decisions when the actual impact is unavailable', () => {
    render([{ ...pending(1), balance: null }]);
    open(1);
    expect(button('Approve −1 pt').disabled).toBeTrue();
    expect(button('Deny').disabled).toBeTrue();
    click('Retry');
    refresh([pending(1)]);
    expect(content()).toContain('+4 → +3 pts');
  });
  it('keeps a lost decision locked, checks status before replay and never changes its request ID', () => {
    render([pending(1), pending(2)]);
    open(1);
    click('Approve −1 pt');
    const { receipt, path, execute } = registered();
    execute.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(content()).toContain('Unconfirmed');
    expect(button('Approve −1 pt')).toBeUndefined();
    expect(button('Retry decision')).toBeUndefined();
    click('Check status');
    http.expectOne(path).flush('', { status: 404, statusText: 'Missing' });
    fixture.detectChanges();
    expect(content()).toContain('Unconfirmed');
    click('Check status');
    http.expectOne(path).flush(receipt);
    fixture.detectChanges();
    open(2, [receipt]);
    click('Review original decision');
    click('Retry decision');
    http.expectOne(path + '/execute').flush({ ...receipt, status: 'APPLIED', balanceAfter: 3 });
    refresh([pending(2)]);
    expect(content('[data-testid="review-detail"]')).toContain('Crew 2');
  });

  it('restores a server receipt after reload and names the competing outcome', () => {
    render(
      [],
      [
        {
          requestId: 'r1',
          action: {
            eventId: 1,
            recipientId: 11,
            decision: 'DENY',
            eventRevision: 3,
            accountRevision: 7,
            agedOut: false,
          },
          status: 'REJECTED',
          outcome: 'APPROVED',
          finalPoints: 2,
          snapshot: pending(1),
        },
      ]
    );
    expect(content()).toContain('Crew 1');
    expect(content()).toContain('Approved');
    expect(content()).toContain('+2 pts');
  });

  it('stages arrivals without replacing a pinned denial while a different approval completes', () => {
    render([pending(1), pending(2)]);
    open(1);
    click('Approve −1 pt');
    const { receipt, execute } = registered();
    open(2);
    click('Deny');
    const dialog = content('dialog');
    expect(dialog).toContain('Crew 2');
    execute.flush({ ...receipt, status: 'APPLIED' });
    refresh([pending(2), pending(3)]);
    expect(content('dialog')).toEqual(dialog);
    expect(content()).toContain('1 new DPM');
    expect(root.querySelector('[data-dpm-id="3"]')).toBeNull();
    const held = new KeyboardEvent('keydown', {
      key: 'Enter',
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    button('Confirm denial').dispatchEvent(held);
    expect(held.defaultPrevented).toBeTrue();
    click('Cancel');
    click('1 new DPM · Show');
    expect(root.querySelector('[data-dpm-id="3"]')).toBeTruthy();
  });

  it('withdraws a stale confirmation and requires fresh review when another decision changes this balance', () => {
    render([pending(1), { ...pending(2), recipientId: 11 }]);
    open(1);
    click('Approve −1 pt');
    const { receipt, execute } = registered();
    open(2);
    click('Deny');
    execute.flush({ ...receipt, status: 'APPLIED' });
    refresh([{ ...pending(2), recipientId: 11, balance: 3, accountRevision: 8 }]);
    expect(content('dialog')).toBeUndefined();
    expect(content()).toContain('Review');
    expect(content()).toContain('+3 → +2 pts');
  });

  it('finds a deep link on page two and restores its filtered position and edits without restoring a confirmation', () => {
    const rows = Array.from({ length: 13 }, (_, i) => pending(i + 1));
    route.next(convertToParamMap({ dpm: '12' }));
    render(rows);
    expect(content('[data-testid="review-detail"]')).toContain('Crew 12');
    click('Edit points');
    input('review-points', '+3');
    click('Approve +3 pts');
    fixture.destroy();
    render(rows);
    expect(content('dialog')).toBeUndefined();
    expect(button('Approve +3 pts')).toBeDefined();
    route.next(convertToParamMap({}));
    fixture.detectChanges();
    expect(content('[data-dpm-id="12"]')).toContain('Edited');
    expect(root.querySelector('[data-dpm-id="1"]')).toBeNull();
  });

  it('clears inaccessible details, edits and open dialogs on reassignment, with no fallback target', () => {
    render([pending(1), pending(2)]);
    open(1);
    click('Edit points');
    input('review-points', '+3');
    click('Refresh');
    refresh([pending(2)]);
    expect(content()).not.toContain('Crew 1');
    expect(content()).toContain('unavailable');
    expect(content('[data-testid="review-detail"]')).toBeUndefined();
    expect(auth.rememberTask).toHaveBeenCalledWith('review', 17, jasmine.anything(), false);
  });
  it('requires explicit review of an earlier conflicting registration, never executing a substitution', () => {
    render();
    open(1);
    click('Approve −1 pt');
    const register = http.expectOne((r) => r.url.endsWith('/register'));
    const original = {
      requestId: crypto.randomUUID(),
      action: { ...register.request.body, decision: 'DENY' },
      status: 'REGISTERED',
      snapshot: pending(1),
    };
    register.flush(original);
    fixture.detectChanges();
    expect(content()).toContain('Unconfirmed denial');
    expect(content()).toContain(original.requestId);
    expect(button('Retry decision')).toBeUndefined();
    click('Review original decision');
    click('Retry decision');
    http
      .expectOne(api + '/decisions/' + original.requestId + '/execute')
      .flush({ ...original, status: 'APPLIED', outcome: 'DENIED', balanceAfter: 4 });
    refresh([], [{ ...original, status: 'APPLIED', balanceAfter: 4, outcome: 'DENIED' }]);
    expect(content()).toContain('Denied');
  });

  it('reconciles a lost competing registration to the original issued in another tab even after returning', () => {
    render();
    open(1);
    click('Approve −1 pt');
    const register = http.expectOne((r) => r.url.endsWith('/register'));
    const path = register.request.url.replace('/register', '');
    const original = {
      requestId: crypto.randomUUID(),
      action: { ...register.request.body, decision: 'DENY' },
      status: 'REGISTERED',
      snapshot: pending(1),
    };
    register.error(new ProgressEvent('error'));
    fixture.detectChanges();
    fixture.destroy();
    render([pending(1)], [original]);
    const losing = root.querySelector('[data-testid="decision-receipt"]')!;
    expect(losing.textContent).toContain('approval');
    losing.querySelector('button')!.click();
    http.expectOne(path).flush(original);
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-testid="decision-receipt"]').length).toBe(1);
    expect(content()).toContain('Unconfirmed denial');
    expect(button('Review original decision')).toBeDefined();
  });

  it('allows explicit retry with exactly the same ID and payload when interrupted before registration', () => {
    render();
    open(1);
    click('Approve −1 pt');
    const register = http.expectOne((r) => r.url.endsWith('/register'));
    const path = register.request.url.replace('/register', '');
    const action = register.request.body;
    register.error(new ProgressEvent('error'));
    fixture.detectChanges();
    click('Check status');
    http.expectOne(path).flush('', { status: 404, statusText: 'Missing' });
    fixture.detectChanges();
    expect(content()).toContain('Unconfirmed');
    click('Retry decision');
    const retry = http.expectOne(register.request.url);
    expect(retry.request.body).toEqual(action);
    retry.flush({
      requestId: path.split('/').pop(),
      action,
      status: 'REGISTERED',
      snapshot: pending(1),
    });
    http.expectOne(path + '/execute').error(new ProgressEvent('error'));
  });

  it('preserves revision context for same-owner reauthentication before accepting a fresh balance', () => {
    render();
    open(1);
    click('Edit points');
    input('review-points', '+2');
    click('Approve +2 pts');
    fixture.destroy();
    render([{ ...pending(1), balance: 1, accountRevision: 9 }]);
    expect(content('dialog')).toBeUndefined();
    expect(button('Approve +2 pts').disabled).toBeTrue();
    expect(content()).toContain('+1 → +3 pts');
    click('I’ve reviewed the changes');
    expect(button('Approve +2 pts').disabled).toBeFalse();
  });

  it('keeps active filters and visits every survivor across a shrinking page boundary', () => {
    const rows = Array.from({ length: 24 }, (_, i) => pending(i + 1));
    render(rows);
    click('Assigned to me');
    open(20);
    for (const id of [20, 22, 24]) {
      expect(content('[data-testid="review-detail"]')).toContain('Crew ' + id);
      click('Approve −1 pt');
      const { receipt, execute } = registered();
      execute.flush({
        ...receipt,
        status: 'APPLIED',
        balanceAfter: 3,
        outcome: 'APPROVED',
        finalPoints: -1,
      });
      rows.splice(
        rows.findIndex((row) => row.id === id),
        1
      );
      refresh(rows);
    }
    expect(content()).toContain('9 matching of 21 pending');
    expect(content('[data-testid="review-detail"]')).toContain('Crew 2');
  });

  it('hides private content on authority loss even before the router navigates away', () => {
    render();
    open(1);
    click('Deny');
    auth.userData.role = 'DRIVER';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(content()).not.toContain('Crew 1');
    expect(content('dialog')).toBeUndefined();
  });

  it('never retargets a live action to a different selected row under a pointer', () => {
    render([pending(1), pending(2)]);
    open(1);
    const oldApprove = button('Approve −1 pt');
    open(2);
    expect(button('Approve −1 pt')).not.toBe(oldApprove);
    oldApprove.click();
    http.expectNone((r) => r.url.endsWith('/register'));
  });

  it('returns status checks to an explicit review, including the impact of the original action', () => {
    render();
    open(1);
    click('Deny');
    click('Confirm denial');
    const register = http.expectOne((r) => r.url.endsWith('/register'));
    const original = {
      requestId: crypto.randomUUID(),
      action: { ...register.request.body, decision: 'APPROVE', proposedPoints: 2 },
      status: 'REGISTERED',
      snapshot: pending(1),
    };
    register.error(new ProgressEvent('error'));
    fixture.detectChanges();
    click('Check status');
    http.expectOne(register.request.url.replace('/register', '')).flush(original);
    fixture.detectChanges();
    expect(button('Retry decision')).toBeUndefined();
    click('Review original decision');
    expect(content('[data-testid="decision-receipt"]')).toContain('+4 → +6 pts');
  });
  it('never guesses a target from conflicting deep links', () => {
    route.next(convertToParamMap({ dpm: ['1', '2'] }));
    render([pending(1), pending(2)]);
    expect(content('[data-testid="review-detail"]')).toBeUndefined();
    expect(content()).toContain('unavailable');
  });

  it('withdraws a manager’s private pending receipt if a refresh loses its recipient', () => {
    auth.userData.role = 'MANAGER';
    render();
    open(1);
    click('Approve −1 pt');
    const { execute } = registered();
    execute.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(content('[data-testid="decision-receipt"]')).toContain('Crew 1');
    click('Refresh');
    refresh([]);
    expect(content()).not.toContain('Crew 1');
    expect(content('[data-testid="decision-receipt"]')).toBeUndefined();
    expect(task).toEqual(
      jasmine.objectContaining({
        pending: [jasmine.objectContaining({ requestId: jasmine.any(String) })],
      })
    );
    expect(button('Retry decision')).toBeUndefined();
  });

  it('restores an uncertain event only after verifying the same pending revisions', () => {
    render();
    open(1);
    click('Approve −1 pt');
    const register = http.expectOne((r) => r.url.endsWith('/register'));
    register.error(new ProgressEvent('error'));
    fixture.detectChanges();
    fixture.destroy();
    render();
    expect(content('[data-testid="decision-receipt"]')).toContain('Crew 1');
    fixture.destroy();
    render([{ ...pending(1), accountRevision: 8, balance: 5 }]);
    expect(content('[data-testid="decision-receipt"]')).not.toContain('Crew 1');
  });
  const earlier = {
    requestId: 'first',
    status: 'REGISTERED',
    action: {
      decision: 'DENY',
      eventId: 1,
      recipientId: 11,
      eventRevision: 3,
      accountRevision: 7,
      agedOut: false,
    },
    snapshot: pending(1),
  };

  it('checks the latest assignment before rendering any detail on a row click or a browser Forward', () => {
    render([pending(1), pending(2)]);
    root.querySelector<HTMLButtonElement>('[data-dpm-id="1"]')!.click();
    fixture.detectChanges();
    expect(content('[data-testid="review-detail"]')).toBeUndefined();
    refresh([pending(1), pending(2)]);
    expect(content('[data-testid="review-detail"]')).toContain('Crew 1');
    route.next(convertToParamMap({}));
    fixture.detectChanges();
    route.next(convertToParamMap({ dpm: '1' }));
    fixture.detectChanges();
    expect(content('[data-testid="review-detail"]')).toBeUndefined();
    refresh([pending(2)]);
    expect(content()).not.toContain('Crew 1');
    expect(content()).toContain('unavailable');
  });

  it('withdraws a terminal receipt on refresh when ownership cannot be reverified', () => {
    auth.userData.role = 'MANAGER';
    render([], [{ ...earlier, status: 'APPLIED', outcome: 'DENIED' }]);
    expect(content()).toContain('Crew 1');
    click('Refresh');
    expect(content()).not.toContain('Crew 1');
    refresh([]);
    expect(content('[data-testid="decision-receipt"]')).toBeUndefined();
  });

  it('requires explicit review of a recovered registration even if only the winning key remains', () => {
    render([pending(1)], [earlier]);
    expect(button('Retry decision')).toBeUndefined();
    click('Review original decision');
    expect(button('Retry decision')).toBeDefined();
    fixture.destroy();
    render([pending(1)], [earlier]);
    expect(button('Retry decision')).toBeUndefined();
    expect(button('Review original decision')).toBeDefined();
  });
  it('does not redisplay a withdrawn receipt on a late acknowledgement error', () => {
    auth.userData.role = 'MANAGER';
    render([], [{ ...earlier, status: 'APPLIED', outcome: 'DENIED' }]);
    click('Acknowledge');
    const ack = http.expectOne(api + '/decisions/first/acknowledge');
    click('Refresh');
    refresh([]);
    expect(content()).not.toContain('Crew 1');
    ack.error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(content()).not.toContain('Crew 1');
  });

  it('allows an authorized registration to resolve when a different reviewer removed the pending row', () => {
    auth.userData.role = 'MANAGER';
    render([], [earlier]);
    expect(content()).toContain('Crew 1');
    click('Review original decision');
    click('Retry decision');
    const rejected = { ...earlier, status: 'REJECTED', outcome: 'APPROVED', finalPoints: 2 };
    http.expectOne(api + '/decisions/first/execute').flush(rejected);
    refresh([], [rejected]);
    expect(content()).toContain('Approved');
  });
});
