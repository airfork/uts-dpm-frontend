import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { NotificationService } from '../services/notification.service';
import { AuthService } from '../services/auth.service';
import { captureAccessLink } from './access-link';
import { AUTH_ROUTES } from './auth.routes';
import { authInterceptor } from './auth.interceptor.fn';

describe('Account access', () => {
  const api = environment.baseUrl + '/auth/access/';
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  const page = () => harness.routeNativeElement!;
  const input = (id: string, value: string) => {
    const element = page().querySelector<HTMLInputElement>('#' + id)!;
    element.value = value;
    element.dispatchEvent(new Event('input'));
    harness.detectChanges();
  };
  const submit = () => {
    page().querySelector('form')!.dispatchEvent(new Event('submit'));
    harness.detectChanges();
  };

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(AUTH_ROUTES),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: {} },
      ],
    });
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  const token = 'B'.repeat(43);
  function open(value = token) {
    const previous = location.href;
    try {
      history.replaceState(null, '', '/access#token=' + value);
      captureAccessLink();
      expect(location.pathname + location.hash).toBe('/access');
    } finally {
      history.replaceState(null, '', previous);
    }
  }

  it('checks without consuming, validates locally, and saves only the link and new password', async () => {
    open();
    await harness.navigateByUrl('/access');
    const check = http.expectOne(api + 'check');
    expect(check.request.body).toEqual({ token });
    check.flush({ kind: 'SETUP' });
    harness.detectChanges();
    expect(page().textContent).toContain('Set up your account');
    expect(page().textContent).not.toContain(token);
    expect(JSON.stringify([history.state, sessionStorage, localStorage])).not.toContain(token);
    expect(page().textContent).toContain('Use at least 8 characters.');
    expect(page().textContent).not.toContain('UTF-8');
    input('newPassword', ' '.repeat(8));
    input('confirmPassword', ' '.repeat(8));
    submit();
    http.expectNone(api + 'save');
    expect(page().textContent).toContain('Use more than spaces');
    input('newPassword', 'é'.repeat(37));
    input('confirmPassword', 'é'.repeat(37));
    submit();
    expect(document.activeElement?.id).toBe('newPassword');
    expect(page().textContent).toContain(
      'Shorten your password. Some characters, like emoji, take more space.'
    );
    http.expectNone(api + 'save');
    input('newPassword', 'longEnough');
    submit();
    expect(document.activeElement?.id).toBe('confirmPassword');
    http.expectNone(api + 'save');
    input('confirmPassword', 'longEnough');
    submit();
    submit();
    const save = http.expectOne(api + 'save');
    expect(save.request.body).toEqual({ token, password: 'longEnough' });
    save.flush(null, { status: 204, statusText: 'No Content' });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(page().textContent).toContain('Password saved.');
  });

  it('requires explicit sign-out before using a link and honors cancellation with unsaved work', async () => {
    const auth = TestBed.inject(AuthService);
    auth.login('sam', 'old').subscribe();
    const payload = btoa(JSON.stringify({ accountId: 2, exp: 9999999999 }));
    http.expectOne(environment.baseUrl + '/auth/login').flush({ token: 'a.' + payload + '.x' });
    http.expectOne(environment.baseUrl + '/auth/session').flush({
      accountId: 2,
      role: 'MANAGER',
      name: 'Sam',
      username: 'sam',
      changeRequired: false,
    });
    auth.saveDraft(2, { notes: 'private' });
    open();
    await harness.navigateByUrl('/access');
    http.expectOne(api + 'check').flush({ kind: 'RESET' });
    harness.detectChanges();
    expect(page().querySelector('form')).toBeNull();
    expect(page().textContent).toContain('other tabs');
    expect(page().textContent).toContain('discards unsaved work');
    expect(page().textContent).toContain('private window');
    expect(page().querySelector('a[href="/login"]')?.textContent).toContain('Return to my account');
    const signOut = page().querySelector('button.primary') as HTMLButtonElement;
    spyOn(window, 'confirm').and.returnValues(false, true);
    signOut.click();
    expect(auth.draft?.notes).toBe('private');
    expect(auth.isAuthenticated()).toBeTrue();
    signOut.click();
    harness.detectChanges();
    expect(auth.hasCredential).toBeFalse();
    expect(page().querySelector('form')).not.toBeNull();
  });

  it('retires the old form on same-page replacement and offers another link on expiry', async () => {
    open();
    await harness.navigateByUrl('/access');
    http.expectOne(api + 'check').flush({ kind: 'RESET' });
    harness.detectChanges();
    input('newPassword', 'privatevalue');
    open('C'.repeat(43));
    http.expectOne(api + 'check').flush({ kind: 'SETUP' });
    harness.detectChanges();
    expect(page().querySelector<HTMLInputElement>('#newPassword')!.value).toBe('');
    input('newPassword', 'longEnough');
    input('confirmPassword', 'longEnough');
    submit();
    http.expectOne(api + 'save').flush(null, { status: 410, statusText: 'Gone' });
    harness.detectChanges();
    expect(page().querySelector('form')).toBeNull();
    expect(page().textContent).toContain('Request a new link');
  });

  it('keeps valid input for a rejected save, hides server details and supports retry', async () => {
    open();
    await harness.navigateByUrl('/access');
    http.expectOne(api + 'check').flush(null, { status: 500, statusText: 'Server error' });
    harness.detectChanges();
    page().querySelector<HTMLButtonElement>('button.primary')!.click();
    http.expectOne(api + 'check').flush({ kind: 'RESET' });
    harness.detectChanges();
    input('newPassword', 'é'.repeat(36));
    input('confirmPassword', 'é'.repeat(36));
    submit();
    http.expectOne(api + 'save').flush({ message: token }, { status: 422, statusText: 'Invalid' });
    harness.detectChanges();
    expect(page().textContent).not.toContain(token);
    expect(page().querySelector<HTMLInputElement>('#newPassword')!.value).toBe('é'.repeat(36));
    expect(document.activeElement?.id).toBe('newPassword');
    expect(page().querySelector('[role=alert]')?.textContent).toContain(
      'Choose a different password'
    );
  });

  it('requests once for a valid email and gives a neutral receipt', async () => {
    await harness.navigateByUrl('/forgot');
    input('email', 'not-an-email');
    submit();
    http.expectNone(api + 'request');
    expect(document.activeElement?.id).toBe('email');
    input('email', 'sam@example.org');
    submit();
    submit();
    const request = http.expectOne(api + 'request');
    expect(request.request.body).toEqual({ email: 'sam@example.org' });
    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 202, statusText: 'Accepted' });
    harness.detectChanges();
    expect(page().textContent).toContain('Check your email');
    expect(page().textContent).not.toContain('sam@example.org');
  });

  it('offers another link without checking a missing token', async () => {
    await harness.navigateByUrl('/access');
    http.expectNone(api + 'check');
    expect(page().querySelector('a[href="/forgot"]')?.textContent).toContain('Request a new link');
  });
});
