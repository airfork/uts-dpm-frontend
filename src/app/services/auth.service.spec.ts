import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { authInterceptor } from '../auth/auth.interceptor.fn';
import { environment } from '../../environments/environment';

describe('AuthService and authenticated requests', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let client: HttpClient;
  let router: jasmine.SpyObj<Router>;
  let completed: string | undefined;
  const api = environment.baseUrl;
  const account = {
    accountId: 2,
    name: 'Sam',
    username: 'sam@example.org',
    role: 'MANAGER',
    changeRequired: false,
  };
  const token = (accountId = 2) =>
    'x.' +
    btoa(
      JSON.stringify({
        sub: account.username,
        accountId,
        role: 'ADMIN',
        exp: Math.floor(Date.now() / 1000) + 60,
      })
    ) +
    '.x';

  beforeEach(() => {
    localStorage.clear();
    completed = undefined;
    router = jasmine.createSpyObj('Router', ['navigateByUrl'], {
      url: '/dpm?tab=new',
      lastSuccessfulNavigation: () => (completed ? { finalUrl: completed } : null),
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function login(user = account) {
    const jwt = token(user.accountId);
    auth.login(account.username, 'password').subscribe();
    const req = http.expectOne(api + '/auth/login');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    expect(req.request.body).toEqual({ username: account.username, password: 'password' });
    req.flush({ token: jwt });
    const check = http.expectOne(api + '/auth/session');
    expect(check.request.headers.get('Authorization')).toBe('Bearer ' + jwt);
    check.flush(user);
  }

  it('publishes only verified identity and stores no separate permissions', () => {
    login();
    expect(auth.userData.role).toBe('MANAGER');
    expect(auth.isAuthenticated()).toBeTrue();
    expect(Object.keys(localStorage)).toEqual(['token']);
    client.get('https://outside.example.org/api/test').subscribe();
    const external = http.expectOne('https://outside.example.org/api/test');
    expect(external.request.headers.has('Authorization')).toBeFalse();
    external.flush({});
  });

  it('recovers only the same owner after idle expiry, a failed login and required setup', fakeAsync(() => {
    login();
    auth.saveDraft(2, { notes: 'private' });
    tick(61000);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
    expect(auth.userData.username).toBe('');
    expect(auth.draft).toBeUndefined();
    expect(JSON.stringify([sessionStorage, localStorage])).not.toContain('private');
    auth.login('bad', 'bad').subscribe({ error: (e) => expect(e.status).toBe(401) });
    http.expectOne(api + '/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });
    login({ ...account, changeRequired: true });
    expect(auth.destination()).toBe('/passwordChange');
    expect(auth.draft).toBeUndefined();
    auth
      .changePassword({ currentPassword: 'old', newPassword: 'new', confirmPassword: 'new' })
      .subscribe();
    http.expectOne(api + '/auth/changePassword').flush(null);
    http.expectOne(api + '/auth/session').flush(account);
    expect(auth.destination()).toBe('/dpm?tab=new');
    expect(auth.draft?.notes).toBe('private');
    tick(61000);
  }));

  for (const next of [
    { ...account, role: 'DRIVER' },
    { ...account, accountId: 99 },
  ]) {
    it('removes inaccessible work after returning as ' + next.role + ' #' + next.accountId, () => {
      login();
      auth.saveDraft(2, { notes: 'private' });
      client.get(api + '/task').subscribe({ error: () => {} });
      http.expectOne(api + '/task').flush(null, { status: 401, statusText: 'Unauthorized' });
      login(next);
      expect(auth.draft).toBeUndefined();
      expect(auth.destination()).toBe(next.role === 'DRIVER' ? '/' : '/approvals');
    });
  }

  for (const status of [401, 303] as const) {
    it('keeps work concealed after ' + status + ' until the same verified account returns', () => {
      login();
      auth.rememberTask('review', 2, { notes: 'original' }, true);
      auth.saveDraft(2, { recipientId: 10, groupRevision: 1, typeId: 3, notes: 'original' });
      auth.interrupt(status);
      expect(auth.draft).toBeUndefined();
      expect(auth.taskState('review')).toBeUndefined();
      login();
      expect(auth.draft?.recipientId).toBe(10);
      expect(auth.taskState('review')).toEqual({ notes: 'original' });
      expect(JSON.stringify([localStorage, sessionStorage])).not.toContain('original');
    });
  }

  it('warns about edits, rejects stale writers and forgets revoked work', () => {
    login();
    auth.rememberTask('review', 2, { id: 10 }, true);
    spyOn(window, 'confirm').and.returnValue(false);
    expect(auth.logout()).toBeFalse();
    auth.interrupt(401);
    login({ ...account, role: 'SUPERVISOR' });
    expect(auth.taskState('review')).toBeUndefined();
    auth.rememberTask('review', 2, { id: 11 }, true);
    auth.rememberTask('entry', 99, { id: 99 }, true);
    expect(auth.taskState('entry')).toBeUndefined();
    login();
    expect(auth.taskState('review')).toBeUndefined();
    auth.rememberTask('entry', 2, { id: 42 }, false);
    auth.interrupt(401);
    login({ ...account, accountId: 5 });
    expect(auth.taskState('entry')).toBeUndefined();
  });

  it('warns on deliberate sign-out and forgets the draft only when confirmed', () => {
    login();
    auth.saveDraft(2, { block: '123' });
    spyOn(window, 'confirm').and.returnValues(false, true);
    expect(auth.logout()).toBeFalse();
    expect(auth.draft?.block).toBe('123');
    expect(auth.logout()).toBeTrue();
    login();
    expect(auth.draft).toBeUndefined();
  });

  it('does not deliver delayed success or failure to a new generation of the same login', () => {
    login();
    const result = jasmine.createSpy();
    for (const url of ['/list', '/late'])
      client.get(api + url).subscribe({ next: result, error: result });
    auth.logout();
    login();
    http.expectOne(api + '/list').flush({ private: true });
    http.expectOne(api + '/late').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(result).not.toHaveBeenCalled();
    expect(auth.isAuthenticated()).toBeTrue();
  });

  it('withdraws authority and late content after a forbidden request', () => {
    login();
    const result = jasmine.createSpy();
    client.get(api + '/old').subscribe(result);
    client.get(api + '/forbidden').subscribe({ error: () => {} });
    http.expectOne(api + '/forbidden').flush(null, { status: 403, statusText: 'Forbidden' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/errors/403');
    expect(auth.userData.role).toBe('');
    http.expectOne(api + '/old').flush({ private: true });
    expect(result).not.toHaveBeenCalled();
    auth.refresh().subscribe();
    http.expectOne(api + '/auth/session').flush({ ...account, role: 'DRIVER' });
    expect(auth.userData.role).toBe('DRIVER');
  });

  it('distinguishes another tab expiring the same token from deliberate sign-out', () => {
    login();
    auth.saveDraft(2, { block: '1' });
    const late = Date.now() + 61000;
    spyOn(Date, 'now').and.returnValue(late);
    localStorage.removeItem('token');
    window.dispatchEvent(new StorageEvent('storage', { key: 'token' }));
    expect(auth.userData.role).toBe('');
    login();
    expect(auth.draft?.block).toBe('1');
    localStorage.removeItem('token');
    window.dispatchEvent(new StorageEvent('storage', { key: 'token' }));
    login();
    expect(auth.draft).toBeUndefined();
  });

  function replaceStoredToken(value: string | null) {
    const oldValue = localStorage.getItem('token');
    if (value) localStorage.setItem('token', value);
    else localStorage.removeItem('token');
    window.dispatchEvent(new StorageEvent('storage', { key: 'token', oldValue, newValue: value }));
  }

  it('keeps an expired draft locked through same-owner replacement until authorized sign-in', () => {
    login();
    auth.entered('/dpm', ['MANAGER']);
    auth.saveDraft(2, { notes: 'private' });
    auth.interrupt(401);
    replaceStoredToken(token());
    expect(auth.isAuthenticated()).toBeFalse();
    expect(auth.draft).toBeUndefined();
    login();
    expect(auth.destination()).toBe('/dpm');
    expect(auth.draft?.notes).toBe('private');
  });

  for (const replacement of ['another account', 'role loss', 'deliberate logout']) {
    it('drops locked draft on ' + replacement, () => {
      login();
      auth.saveDraft(2, { notes: 'private' });
      auth.interrupt(401);
      replaceStoredToken(token(replacement === 'another account' ? 3 : 2));
      if (replacement === 'deliberate logout') replaceStoredToken(null);
      if (replacement === 'role loss') login({ ...account, role: 'DRIVER' });
      login();
      expect(auth.draft).toBeUndefined();
    });
  }

  for (const interruption of ['idle', 'other tab']) {
    it('captures the completed query-only navigation on expiry in ' + interruption, () => {
      login({ ...account, role: 'ADMIN' });
      auth.entered('/users/8', ['ADMIN']);
      completed = '/users/8?tab=dpms#history';
      if (interruption === 'idle') auth.interrupt(401);
      else {
        const late = Date.now() + 61000;
        spyOn(Date, 'now').and.returnValue(late);
        replaceStoredToken(null);
      }
      login({ ...account, role: 'ADMIN' });
      expect(auth.destination()).toBe('/users/8?tab=dpms#history');
    });
  }

  it('rechecks password setup after a 303 and does not mistake a password-change 401 for validation', () => {
    login();
    auth.entered('/users/2', ['ADMIN', 'MANAGER']);
    client.get(api + '/private').subscribe({ error: () => {} });
    http.expectOne(api + '/private').flush(null, { status: 303, statusText: 'See Other' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/passwordChange');
    auth
      .changePassword({ currentPassword: 'old', newPassword: 'new', confirmPassword: 'new' })
      .subscribe({ error: () => {} });
    http
      .expectOne(api + '/auth/changePassword')
      .flush(null, { status: 401, statusText: 'Expired' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
    login();
    expect(auth.destination()).toBe('/users/2');
  });

  it('locks a replaced tab even before storage notification and never erases the newer token', () => {
    login();
    const replacement = token(3);
    localStorage.setItem('token', replacement);
    client.post(api + '/task', {}).subscribe({ error: () => {} });
    http.expectNone(api + '/task');
    window.dispatchEvent(new StorageEvent('storage', { key: 'token', newValue: replacement }));
    expect(auth.userData.username).toBe('');
    expect(localStorage.getItem('token')).toBe(replacement);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('does not overwrite another tab from a pending login', () => {
    auth.login('a', 'b').subscribe({ next: () => fail('old login'), error: () => {} });
    const replacement = token(3);
    localStorage.setItem('token', replacement);
    http.expectOne(api + '/auth/login').flush({ token: token() });
    expect(localStorage.getItem('token')).toBe(replacement);
  });
});
