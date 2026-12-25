import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { DpmService } from '../../services/dpm.service';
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
    managers: ['Alex'],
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
          provide: AuthService,
          useValue: { userData: { accountId: 77, username: 'admin@example.org' } },
        },
        { provide: DpmService, useValue: {} },
        {
          provide: NotificationService,
          useValue: jasmine.createSpyObj('notifications', ['showSuccess', 'showError']),
        },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        {
          provide: ActivatedRoute,
          useValue: { params, queryParamMap, snapshot: { queryParamMap: queryParamMap.value } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UserDetailComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(users + '/12').flush(profile);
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

  function review() {
    button('Resend setup link').click();
    http.expectOne(users + '/12').flush(changed);
    fixture.detectChanges();
  }

  it('reviews the latest name, email and purpose, then queues only the confirmed tuple once', () => {
    const trigger = button('Resend setup link');
    trigger.focus();
    trigger.click();
    trigger.click();
    expect(host.querySelector('dialog')).toBeNull();
    http.expectOne(users + '/12').flush(changed);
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
    http.expectOne(users + '/12').flush(profile);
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
    http.expectOne(users + '/12').flush(profile);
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
    const lookup = http.expectOne(users + '/12');
    params.next({ id: '13' });
    expect(lookup.cancelled).toBeTrue();
    http.expectOne(users + '/13').flush(changed);
    fixture.detectChanges();
    expect(host.querySelector<HTMLInputElement>('#userEmail')?.value).toBe(changed.email);
    button('Send reset link').click();
    http.expectOne(users + '/13').flush(changed);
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
    http.expectOne(users + '/22').flush(profile);
    fixture.detectChanges();
    expect(host.querySelector('dialog')).toBeNull();
  });

  it('reloads the profile after an edit and uses its updated purpose', () => {
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = changed.email;
    email.dispatchEvent(new Event('input'));
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne({ method: 'PATCH', url: users + '/12' }).flush(null);
    http.expectOne(users + '/12').flush(changed);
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
    const lookup = http.expectOne(users + '/12');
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
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    button('Resend setup link').click();
    http.expectNone({ method: 'GET', url: users + '/12' });
    email.value = 'draft@example.org';
    email.dispatchEvent(new Event('input'));
    http.expectOne({ method: 'PATCH', url: users + '/12' }).flush(null);
    http.expectOne(users + '/12').flush(changed);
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
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/12' });
    expect(patch.request.body).toEqual({ email: 'draft@example.org', addressRevision: 2 });
    patch.flush(null, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(host.querySelector('form [role=alert]')?.textContent).toContain('Refresh the page');
    expect(email.value).toBe('draft@example.org');
    expect(button('Update').disabled).toBeTrue();
  });

  it('uses the new revision for a fresh draft after a successful email change', () => {
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = changed.email;
    email.dispatchEvent(new Event('input'));
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne({ method: 'PATCH', url: users + '/12' }).flush(null);
    http.expectOne(users + '/12').flush(changed);
    fixture.detectChanges();
    email.value = 'second@example.org';
    email.dispatchEvent(new Event('input'));
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/12' });
    expect(patch.request.body).toEqual({ email: 'second@example.org', addressRevision: 3 });
    patch.flush(null, { status: 422, statusText: 'Unprocessable Entity' });
  });

  it('keeps self-delete and role edits unavailable after changing the signed-in admin email', () => {
    params.next({ id: '77' });
    http.expectOne(users + '/77').flush({ ...profile, email: 'admin@example.org', role: 'Admin' });
    fixture.detectChanges();
    const email = host.querySelector<HTMLInputElement>('#userEmail')!;
    email.value = 'updated-admin@example.org';
    email.dispatchEvent(new Event('input'));
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne({ method: 'PATCH', url: users + '/77' }).flush(null);
    http
      .expectOne(users + '/77')
      .flush({ ...changed, email: 'updated-admin@example.org', role: 'Admin' });
    fixture.detectChanges();
    expect(host.querySelector<HTMLSelectElement>('#role-select')!.disabled).toBeTrue();
    expect(host.textContent).not.toContain('Delete User');
  });

  it('does not restore a pre-conversion point balance when saving a name typed during conversion', () => {
    params.next({ id: '25' });
    http.expectOne(users + '/25').flush({ ...profile, points: 40 });
    fixture.detectChanges();
    host.querySelector<HTMLInputElement>('#fullTimeCheckBox')!.click();
    const form = host.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    const name = host.querySelector<HTMLInputElement>('#firstname')!;
    name.value = 'Joseph';
    name.dispatchEvent(new Event('input'));
    http.expectOne({ method: 'PATCH', url: users + '/25' }).flush(null);
    http.expectOne(users + '/25').flush({ ...profile, fullTime: true, points: 0 });
    fixture.detectChanges();
    expect(name.value).toBe('Joseph');
    expect(host.querySelector<HTMLInputElement>('#points')!.value).toBe('0');
    form.dispatchEvent(new Event('submit'));
    const patch = http.expectOne({ method: 'PATCH', url: users + '/25' });
    expect(patch.request.body).toEqual({ firstname: 'Joseph' });
    patch.flush(null, { status: 422, statusText: 'Unprocessable Entity' });
  });
});
