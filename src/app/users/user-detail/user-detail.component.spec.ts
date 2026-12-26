import { By } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { BalanceService } from '../../services/balance.service';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { UserDetailComponent } from './user-detail.component';

describe('UserDetailComponent account access', () => {
  const users = environment.baseUrl + '/users';
  const profile = {
    firstname: 'Jo',
    lastname: 'Driver',
    email: 'jo@example.org',
    addressRevision: 2,
    accessKind: 'SETUP',
    points: 0,
    manager: 'Alex',
    managerId: 7,
    reportCount: 0,
    revision: 6,
    role: 'Driver',
    fullTime: false,
  };
  const changed = {
    ...profile,
    addressRevision: 3,
    email: 'current@example.org',
    accessKind: 'RESET',
  };
  let fixture: ComponentFixture<UserDetailComponent>;
  let params: BehaviorSubject<{ id: string }>;
  let queryParamMap: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let http: HttpTestingController;
  let host: HTMLElement;

  beforeEach(() => {
    params = new BehaviorSubject({ id: '12' });
    queryParamMap = new BehaviorSubject(convertToParamMap({ tab: 'detail-actions' }));
    TestBed.configureTestingModule({
      imports: [UserDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: BalanceService,
          useValue: { state: () => of({ outstanding: [], changes: [] }) },
        },
        {
          provide: AuthService,
          useValue: {
            userData: { accountId: 77, username: 'admin@example.org', role: 'ADMIN' },
            taskState: () => undefined,
            rememberTask: () => {},
          },
        },
        provideRouter([]),
        {
          provide: NotificationService,
          useValue: jasmine.createSpyObj('notifications', ['showSuccess', 'showError']),
        },
        {
          provide: ActivatedRoute,
          useValue: { params, queryParamMap, snapshot: { queryParamMap: queryParamMap.value } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(UserDetailComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(users + '/12/profile').flush(profile);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function button(label: string) {
    const found = Array.from(host.querySelectorAll('button')).find(
      (element) => (element.getAttribute('aria-label') ?? element.textContent.trim()) === label
    );
    if (!found) throw new Error('Missing button ' + label);
    return found;
  }

  it('links individual changes to the saved manager with only this recipient', () => {
    expect(host.querySelector('#manager-select')).toBeNull();
    expect(host.querySelector('a[href="/users/7/reassign?only=12"]')?.textContent).toContain(
      'Change manager'
    );
  });

  it('binds ordinary role changes to the displayed revision without sending assignment data', () => {
    const role = host.querySelector<HTMLSelectElement>('#role-select')!;
    role.value = 'Manager';
    role.dispatchEvent(new Event('change'));
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/12' });
    expect(patch.request.body).toEqual({ role: 'Manager', revision: 6 });
    patch.flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(host.querySelector('app-user-form [role=alert]')?.textContent).toContain('role');
    expect(button('Update').disabled).toBeTrue();
  });

  it('requires transfer for a demotion but allows reviewing deletion even with assigned accounts', () => {
    params.next({ id: '7' });
    http.expectOne(users + '/7/profile').flush({ ...profile, role: 'Manager', reportCount: 1 });
    fixture.detectChanges();
    const role = host.querySelector<HTMLSelectElement>('#role-select')!;
    expect(Array.from(role.options, (option) => option.value)).toEqual(['Manager', 'Admin']);
    expect(host.querySelector('a[href="/users/7/reassign"]')?.textContent).toContain(
      'Reassign drivers'
    );
    expect(host.textContent).toContain('1 assigned account');
    expect(
      host.querySelector('a[href="/users/point-balances?delete=7"]')?.textContent?.trim()
    ).toBe('Delete account');
    expect(host.querySelector('a[href="/users/point-balances?email=7"]')).toBeTruthy();
    expect(host.querySelector('dialog')).toBeNull();
  });

  it('clears private profile details after access is lost on a recheck', () => {
    button('Resend setup link').click();
    http.expectOne(users + '/12/profile').flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(host.querySelector('#userEmail')).toBeNull();
    expect(host.textContent).not.toContain(profile.email);
    expect(host.querySelector('a[href="/users"]')).toBeTruthy();
  });

  it('treats a direct event link as a history tab request and unmounts history on Back', () => {
    queryParamMap.next(convertToParamMap({ dpm: '30' }));
    fixture.detectChanges();
    expect(host.querySelector('app-staff-history')).toBeTruthy();
    const request = http.expectOne(environment.baseUrl + '/roster/12/history');
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    fixture.detectChanges();
    expect(host.querySelector('app-staff-history')).toBeNull();
    expect(request.cancelled).toBeTrue();
  });

  it('clears the admin profile if shared history is inaccessible', () => {
    queryParamMap.next(convertToParamMap({ tab: 'dpms' }));
    fixture.detectChanges();
    http
      .expectOne(environment.baseUrl + '/roster/12/history')
      .flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(host.textContent).not.toContain(profile.email);
    expect(host.querySelector('#userEmail')).toBeNull();
    expect(host.querySelector('a[href="/users"]')).toBeTruthy();
  });

  it('activates a tab by keyboard and drops the event query when leaving history', () => {
    const actions = host.querySelector<HTMLElement>('#tab-detail-actions')!;
    actions.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(document.activeElement).toBe(host.querySelector('#tab-dpms'));
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/users', '12'], {
      queryParams: { tab: 'dpms' },
      replaceUrl: true,
    });
  });

  it('conceals a cached profile until a new read and closes the old confirmation', () => {
    review();
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    fixture.detectChanges();
    expect(host.textContent).not.toContain(changed.email);
    expect(host.querySelector('dialog')).toBeNull();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    fixture.detectChanges();
    http.expectOne(users + '/12/profile').flush(profile);
    fixture.detectChanges();
    expect(host.textContent).toContain(profile.email);
    expect(host.querySelector('dialog')).toBeNull();
  });

  it('links email and deletion to separate reviews using only the viewed account ID', () => {
    const actions = host.querySelector('#panel-detail-actions')!;
    expect(
      actions.querySelector('a[href="/users/point-balances?email=12"]')?.textContent?.trim()
    ).toBe('Email balance');
    expect(
      actions.querySelector('a[href="/users/point-balances?delete=12"]')?.textContent?.trim()
    ).toBe('Delete account');
    expect(actions.querySelectorAll('button').length).toBe(1);
  });

  it('allows changing between review roles with the reviewed revision', () => {
    params.next({ id: '7' });
    http
      .expectOne(users + '/7/profile')
      .flush({ ...profile, role: 'Manager', reportCount: 3, revision: 11 });
    fixture.detectChanges();
    const role = host.querySelector<HTMLSelectElement>('#role-select')!;
    role.value = 'Admin';
    role.dispatchEvent(new Event('change'));
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/7' });
    expect(patch.request.body).toEqual({ role: 'Admin', revision: 11 });
    patch.flush(null);
    http
      .expectOne(users + '/7/profile')
      .flush({ ...profile, role: 'Admin', reportCount: 3, revision: 12 });
    fixture.detectChanges();
    expect(role.value).toBe('Admin');
  });

  it('rechecks admin access when a tab resumes and removes the profile after a demotion', () => {
    spyOnProperty(document, 'hidden', 'get').and.returnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    fixture.detectChanges();
    expect(host.querySelector('main')?.hidden).toBeTrue();
    http.expectOne(users + '/12/profile').flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(host.querySelector('#userEmail')).toBeNull();
    expect(host.textContent).not.toContain(profile.email);
    expect(host.querySelector('a[href="/users"]')).toBeTruthy();
  });

  it('preserves the original draft while updating assignment counts on resume', () => {
    const name = host.querySelector<HTMLInputElement>('#firstname')!;
    name.value = 'Joanna';
    name.dispatchEvent(new Event('input'));
    spyOnProperty(document, 'hidden', 'get').and.returnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    http.expectOne(users + '/12/profile').flush({ ...changed, reportCount: 5 });
    fixture.detectChanges();
    expect(host.querySelector('main')?.hidden).toBeFalse();
    expect(host.querySelector<HTMLInputElement>('#firstname')?.value).toBe('Joanna');
    expect(host.textContent).toContain('5 assigned accounts');
    expect(host.querySelector('a[href="/users/point-balances?delete=12"]')).toBeTruthy();
  });

  function review() {
    button('Resend setup link').click();
    http.expectOne(users + '/12/profile').flush(changed);
    fixture.detectChanges();
  }

  it('reviews the latest name, email and purpose, then queues only the confirmed tuple once', () => {
    const trigger = button('Resend setup link');
    trigger.focus();
    trigger.click();
    trigger.click();
    expect(host.querySelector('dialog')).toBeNull();
    http.expectOne(users + '/12/profile').flush(changed);
    fixture.detectChanges();
    const dialog = host.querySelector('dialog')!;
    expect(dialog.textContent).toContain('Send reset link?');
    expect(dialog.textContent).toContain('Jo Driver');
    expect(dialog.textContent).toContain(changed.email);
    expect(dialog.textContent).toContain('one hour');
    expect(dialog.textContent).not.toContain(profile.email);
    expect(document.activeElement).toBe(button('Cancel'));
    fixture.componentInstance.user.set({
      ...fixture.componentInstance.user()!,
      email: 'other@example.org',
      accessKind: 'SETUP',
    });
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Send reset link?');
    const queue = button('Queue email');
    queue.click();
    queue.click();
    fixture.detectChanges();
    trigger.click();
    const request = http.expectOne({ method: 'POST', url: users + '/12/access' });
    expect(request.request.body).toEqual({ email: changed.email, kind: 'RESET' });
    request.flush(null, { status: 202, statusText: 'Accepted' });
    fixture.detectChanges();
    expect(host.querySelector('[role=status]')?.textContent).toContain('Reset email queued.');
  });

  it('returns focus on cancel and never sends the invitation', () => {
    const trigger = button('Resend setup link');
    trigger.focus();
    trigger.click();
    http.expectOne(users + '/12/profile').flush(profile);
    fixture.detectChanges();
    expect(host.querySelector('dialog')?.textContent).toContain('seven days');
    button('Cancel').click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger);
    expect(host.querySelector('dialog')).toBeNull();
  });

  it('refreshes a stale account without resending, requiring a new review', () => {
    review();
    button('Queue email').click();
    http.expectOne(users + '/12/access').flush(null, { status: 409, statusText: 'Conflict' });
    http.expectOne(users + '/12/profile').flush(profile);
    fixture.detectChanges();
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('changed');
    expect(host.querySelector<HTMLInputElement>('#userEmail')?.value).toBe(profile.email);
    review();
    expect(host.querySelector('dialog')?.textContent).toContain(changed.email);
  });

  it('reports throttling without claiming the message was queued', () => {
    review();
    button('Queue email').click();
    http
      .expectOne(users + '/12/access')
      .flush(null, { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Try again later');
    expect(host.textContent).not.toContain('email queued');
  });

  it('cancels a pending lookup on account change and clears confirmations on tab change', () => {
    button('Resend setup link').click();
    const lookup = http.expectOne(users + '/12/profile');
    params.next({ id: '13' });
    expect(lookup.cancelled).toBeTrue();
    http.expectOne(users + '/13/profile').flush(changed);
    fixture.detectChanges();
    expect(host.querySelector<HTMLInputElement>('#userEmail')?.value).toBe(changed.email);
    button('Send reset link').click();
    http.expectOne(users + '/13/profile').flush(changed);
    fixture.detectChanges();
    expect(host.querySelector('dialog')).toBeTruthy();
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    fixture.detectChanges();
    expect(host.querySelector('dialog')).toBeNull();
  });

  it('discards an open confirmation when the route changes accounts', () => {
    review();
    const previousButton = button('Queue email');
    params.next({ id: '22' });
    previousButton.click();
    http.expectOne(users + '/22/profile').flush(profile);
    fixture.detectChanges();
    expect(host.querySelector('dialog')).toBeNull();
  });

  it('reloads the profile after an edit and uses its updated purpose', () => {
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = changed.email;
    email.dispatchEvent(new Event('input'));
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    http.expectOne({ method: 'PATCH', url: users + '/12' }).flush(null);
    http.expectOne(users + '/12/profile').flush(changed);
    fixture.detectChanges();
    expect(button('Send reset link')).toBeTruthy();
  });

  it('preserves an unsaved edit while confirming the actual saved address', () => {
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = 'draft@example.org';
    email.dispatchEvent(new Event('input'));
    review();
    expect(host.querySelector('dialog')?.textContent).toContain(changed.email);
    expect(email.value).toBe('draft@example.org');
  });

  it('cancels an in-flight review on leaving the actions tab', () => {
    button('Resend setup link').click();
    const lookup = http.expectOne(users + '/12/profile');
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    expect(lookup.cancelled).toBeTrue();
    queryParamMap.next(convertToParamMap({ tab: 'detail-actions' }));
    review();
  });

  it('does not claim success if the queue response is lost', () => {
    review();
    button('Queue email').click();
    http.expectOne(users + '/12/access').error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('could not confirm');
    expect(host.textContent).not.toContain('email queued');
  });

  it('preserves later edits while the profile save is in flight', () => {
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = changed.email;
    email.dispatchEvent(new Event('input'));
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    button('Resend setup link').click();
    http.expectNone({ method: 'GET', url: users + '/12' });
    email.value = 'draft@example.org';
    email.dispatchEvent(new Event('input'));
    http.expectOne({ method: 'PATCH', url: users + '/12' }).flush(null);
    http.expectOne(users + '/12/profile').flush(changed);
    fixture.detectChanges();
    expect(email.value).toBe('draft@example.org');
  });

  it('only reports queued when the server returns 202', () => {
    review();
    button('Queue email').click();
    http.expectOne(users + '/12/access').flush(null, { status: 200, statusText: 'OK' });
    fixture.detectChanges();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('could not confirm');
    expect(host.textContent).not.toContain('email queued');
  });

  it('retains the original baseline while preserving a draft on another field', () => {
    const name = host.querySelector<HTMLInputElement>('#firstname')!;
    name.value = 'Joseph';
    name.dispatchEvent(new Event('input'));
    review();
    expect(host.querySelector<HTMLInputElement>('#userEmail')?.value).toBe(profile.email);
    expect(name.value).toBe('Joseph');
  });

  it('binds an email edit to its original revision across an access review, and keeps a conflicting draft', () => {
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = 'draft@example.org';
    email.dispatchEvent(new Event('input'));
    review();
    button('Cancel').click();
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    fixture.detectChanges();
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/12' });
    expect(patch.request.body).toEqual({ email: 'draft@example.org', addressRevision: 2 });
    patch.flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(host.querySelector('app-user-form [role=alert]')?.textContent).toContain(
      'saved email changed'
    );
    expect(email.value).toBe('draft@example.org');
    expect(button('Update').disabled).toBeTrue();
  });

  it('uses the new revision for a fresh draft after a successful email change', () => {
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = changed.email;
    email.dispatchEvent(new Event('input'));
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    http.expectOne({ method: 'PATCH', url: users + '/12' }).flush(null);
    http.expectOne(users + '/12/profile').flush(changed);
    fixture.detectChanges();
    email.value = 'second@example.org';
    email.dispatchEvent(new Event('input'));
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/12' });
    expect(patch.request.body).toEqual({ email: 'second@example.org', addressRevision: 3 });
    patch.flush(null, { status: 422, statusText: 'Unprocessable Entity' });
  });

  it('keeps self-delete and role edits unavailable after changing the signed-in admin email', () => {
    params.next({ id: '77' });
    http
      .expectOne(users + '/77/profile')
      .flush({ ...profile, email: 'admin@example.org', role: 'Admin' });
    fixture.detectChanges();
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = 'updated-admin@example.org';
    email.dispatchEvent(new Event('input'));
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    http.expectOne({ method: 'PATCH', url: users + '/77' }).flush(null);
    http
      .expectOne(users + '/77/profile')
      .flush({ ...changed, email: 'updated-admin@example.org', role: 'Admin' });
    fixture.detectChanges();
    expect(host.querySelector<HTMLSelectElement>('#role-select')!.disabled).toBeTrue();
    expect(host.querySelector('a[href*="?delete="]')).toBeNull();
    expect(host.querySelector('a[href="/users/point-balances?email=77"]')).toBeTruthy();
  });

  function balance() {
    return fixture.debugElement.query(By.css('app-balance'));
  }

  it('keeps one balance controller mounted through navigation and clears the profile on access loss', () => {
    const controller = balance();
    expect(controller).toBeTruthy();
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    fixture.detectChanges();
    expect(balance().componentInstance).toBe(controller.componentInstance);
    queryParamMap.next(convertToParamMap({ dpm: '30' }));
    fixture.detectChanges();
    expect(balance().componentInstance).toBe(controller.componentInstance);
    const reverse = spyOn(controller.componentInstance, 'reverse');
    const input = {
      kind: 'REVERSE',
      recipientId: 12,
      accountRevision: 6,
      eventId: 30,
      eventRevision: 2,
    };
    fixture.debugElement
      .query(By.css('app-staff-history'))
      .triggerEventHandler('reverseApproval', input);
    expect(reverse).toHaveBeenCalledOnceWith(input);
    const current = http.expectOne(environment.baseUrl + '/roster/12/history');
    controller.triggerEventHandler('changed');
    fixture.detectChanges();
    expect(current.cancelled).toBeTrue();
    const reload = http.expectOne(environment.baseUrl + '/roster/12/history');
    const profileRead = http.expectOne(users + '/12/profile');
    controller.triggerEventHandler('accessLost');
    fixture.detectChanges();
    expect(profileRead.cancelled).toBeTrue();
    expect(reload.cancelled).toBeTrue();
    expect(balance()).toBeNull();
    expect(host.textContent).not.toContain(profile.email);
  });

  it('keeps a name draft through conversion without restoring balances or employment', () => {
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    fixture.detectChanges();
    const name = host.querySelector<HTMLInputElement>('#firstname')!;
    name.value = 'Joseph';
    name.dispatchEvent(new Event('input'));
    balance().triggerEventHandler('changed');
    http
      .expectOne(users + '/12/profile')
      .flush({ ...changed, fullTime: true, points: 0, revision: 7 });
    fixture.detectChanges();
    expect(name.value).toBe('Joseph');
    expect(host.querySelector('header')?.textContent).toContain('Full-time');
    host.querySelector('app-user-form form')!.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/12' });
    expect(patch.request.body).toEqual({ firstname: 'Joseph' });
    patch.flush(null, { status: 422, statusText: 'Unprocessable Entity' });
  });

  it('retains an ineligible role draft without allowing a transfer bypass after review', () => {
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    fixture.detectChanges();
    const role = host.querySelector<HTMLSelectElement>('#role-select')!;
    role.value = 'Supervisor';
    role.dispatchEvent(new Event('change'));
    balance().triggerEventHandler('changed');
    http
      .expectOne(users + '/12/profile')
      .flush({ ...profile, role: 'Manager', revision: 7, reportCount: 2 });
    fixture.detectChanges();
    button('Keep my edits').click();
    fixture.detectChanges();
    expect(role.value).toBe('Supervisor');
    expect(host.querySelector('app-user-form [role=alert]')?.textContent).toContain(
      'Reassign drivers'
    );
    expect(button('Update').disabled).toBeTrue();
    params.next({ id: '54' });
    http.expectOne(users + '/54/profile').flush({ ...profile, email: 'next@example.org' });
    fixture.detectChanges();
    expect(role.value).toBe('Driver');
    expect(host.querySelector('app-user-form [role=alert]')).toBeNull();
  });

  it('blocks stale role saves even while the refreshed profile is unavailable', () => {
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    fixture.detectChanges();
    const role = host.querySelector<HTMLSelectElement>('#role-select')!;
    role.value = 'Manager';
    role.dispatchEvent(new Event('change'));
    const form = host.querySelector('app-user-form form')!;
    balance().triggerEventHandler('changed');
    fixture.detectChanges();
    expect(button('Update').disabled).toBeTrue();
    http.expectOne(users + '/12/profile').flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(host.querySelector('header')?.textContent).not.toMatch(/(Part|Full)-time/);
    expect(host.querySelector('#change-employment')).toBeNull();
    form.dispatchEvent(new Event('submit'));
    http.expectNone({ method: 'PATCH', url: users + '/12' });
    button('Retry profile').click();
    http.expectOne(users + '/12/profile').flush({ ...profile, points: 4, revision: 7 });
    fixture.detectChanges();
    expect(role.value).toBe('Manager');
    expect(form.textContent).toContain('+4 pts');
    expect(button('Update').disabled).toBeTrue();
    button('Keep my edits').click();
    form.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/12' });
    expect(patch.request.body).toEqual({ role: 'Manager', revision: 7 });
    patch.flush(null, { status: 409, statusText: 'Conflict' });
  });

  it('requires explicit review before applying a role and email draft to a new balance revision', () => {
    queryParamMap.next(convertToParamMap({ tab: 'info' }));
    fixture.detectChanges();
    const role = host.querySelector<HTMLSelectElement>('#role-select')!;
    role.value = 'Manager';
    role.dispatchEvent(new Event('change'));
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = 'draft@example.org';
    email.dispatchEvent(new Event('input'));
    const form = host.querySelector('app-user-form form')!;
    balance().triggerEventHandler('changed');
    http.expectOne(users + '/12/profile').flush({ ...changed, role: 'Analyst', revision: 7 });
    fixture.detectChanges();
    expect(role.value).toBe('Manager');
    expect(email.value).toBe('draft@example.org');
    expect(form.textContent).toContain(changed.email);
    expect(form.textContent).toContain('Analyst');
    form.dispatchEvent(new Event('submit'));
    http.expectNone({ method: 'PATCH', url: users + '/12' });
    button('Keep my edits').click();
    form.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/12' });
    expect(patch.request.body).toEqual({
      role: 'Manager',
      revision: 7,
      email: 'draft@example.org',
      addressRevision: 3,
    });
    patch.flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    button('Check saved profile').click();
    http.expectOne(users + '/12/profile').flush({ ...changed, role: 'Supervisor', revision: 8 });
    fixture.detectChanges();
    expect(button('Update').disabled).toBeTrue();
    expect(form.textContent).toContain('Supervisor');
    button('Reset').click();
    fixture.detectChanges();
    expect(role.value).toBe('Supervisor');
    expect(email.value).toBe(changed.email);
  });
});
