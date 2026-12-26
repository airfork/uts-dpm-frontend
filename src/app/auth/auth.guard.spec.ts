import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { authGuard, authChildGuard } from './auth.guard';
import { authInterceptor } from './auth.interceptor.fn';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { environment } from '../../environments/environment';

@Component({ template: '' })
class EmptyPageComponent {}

describe('Session guards', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  const session = {
    accountId: 12,
    username: 'test@example.org',
    name: 'T',
    role: 'ADMIN',
    changeRequired: false,
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: EmptyPageComponent, canActivate: [authGuard] },
          { path: 'passwordChange', component: EmptyPageComponent, canActivate: [authGuard] },
          {
            path: 'users',
            canActivateChild: [authChildGuard],
            children: [
              { path: ':id', component: EmptyPageComponent, data: { allowedRoles: ['ADMIN'] } },
            ],
          },
          {
            path: 'dpm',
            component: EmptyPageComponent,
            canActivate: [authGuard],
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            data: { allowedRoles: ['ADMIN', 'MANAGER'] },
          },
          { path: 'errors/403', component: EmptyPageComponent },
          { path: 'approvals', component: EmptyPageComponent },
        ]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: {} },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });
  afterEach(() => {
    localStorage.clear();
    http.verify();
  });

  function storedToken() {
    const payload = {
      accountId: 12,
      sub: session.username,
      role: 'ADMIN',
      exp: Math.floor(Date.now() / 1000) + 60,
    };
    localStorage.setItem('token', 'x.' + btoa(JSON.stringify(payload)) + '.x');
    localStorage.setItem('role', 'ADMIN');
    localStorage.setItem('exp', '9999999999');
  }

  async function navigate(url: string, user = session) {
    const navigation = harness.navigateByUrl(url);
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne(environment.baseUrl + '/auth/session').flush(user);
    await navigation;
    return TestBed.inject(Router).url;
  }

  it('checks even a cold child route against current server role', async () => {
    storedToken();
    expect(await navigate('/users/12', { ...session, role: 'DRIVER' })).toBe('/errors/403');
    expect(TestBed.inject(AuthService).userData.role).toBe('DRIVER');
  });

  it('checks admin access when only the query changes', async () => {
    storedToken();
    expect(await navigate('/dpm')).toBe('/dpm');
    expect(await navigate('/dpm?tab=edit', { ...session, role: 'MANAGER' })).toBe('/errors/403');
  });

  it('sends an anonymous deep link to sign-in even with /login in the query', async () => {
    await harness.navigateByUrl('/dpm?next=/login');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('rejects legacy tokens without account identity and retains the anonymous link', async () => {
    localStorage.setItem(
      'token',
      'x.' + btoa(JSON.stringify({ role: 'ADMIN', exp: 9999999999 })) + '.x'
    );
    await harness.navigateByUrl('/users/12');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(localStorage.getItem('token')).toBeNull();
    const auth = TestBed.inject(AuthService);
    auth.login('test', 'pass').subscribe();
    const payload = { accountId: 12, sub: session.username, role: 'ADMIN', exp: 9999999999 };
    http
      .expectOne(environment.baseUrl + '/auth/login')
      .flush({ token: 'x.' + btoa(JSON.stringify(payload)) + '.x' });
    http.expectOne(environment.baseUrl + '/auth/session').flush(session);
    expect(auth.destination()).toBe('/users/12');
  });

  it('uses role landing for an already signed in login visit', async () => {
    storedToken();
    expect(await navigate('/login')).toBe('/approvals');
  });
});
