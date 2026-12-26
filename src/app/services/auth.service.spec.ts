import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { authInterceptor } from '../auth/auth.interceptor.fn';
import { environment } from '../../environments/environment';

describe('AuthService and authenticated requests', () => {
  let auth: AuthService;
  let listeners: jasmine.Spy;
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
    sessionStorage.clear();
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
    listeners = spyOn(window, 'addEventListener').and.callThrough();
    auth = TestBed.inject(AuthService);
  });
  afterEach(() => {
    http.verify();
    localStorage.clear();
    sessionStorage.clear();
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

  it('keeps unfinished export selections only for the same authorized account', () => {
    const raw = { report: 'DPMS', basis: 'SERVICE', range: 'CUSTOM', from: '10/12/20', to: '' };
    login();
    auth.entered('/datagen', ['ANALYST', 'MANAGER', 'ADMIN']);
    auth.rememberTask('exports', 2, raw, false);
    expect(auth.unsaved).toBeFalse();
    auth.interrupt(401);
    expect(auth.taskState('exports')).toBeUndefined();
    for (const storage of [localStorage, sessionStorage]) {
      expect(JSON.stringify(storage)).not.toContain(raw.from);
    }
    login();
    expect(auth.destination()).toBe('/datagen');
    expect(auth.taskState('exports')).toEqual(raw);
    login({ ...account, role: 'SUPERVISOR' });
    expect(auth.taskState('exports')).toBeUndefined();
    login();
    expect(auth.taskState('exports')).toBeUndefined();
    auth.rememberTask('exports', 2, raw, false);
    login({ ...account, accountId: 3 });
    expect(auth.taskState('exports')).toBeUndefined();
  });

  it('permits only the three public access POST requests without credentials', () => {
    for (const path of ['request', 'check', 'save']) {
      const url = api + '/auth/access/' + path;
      client
        .post(url, {}, { headers: { Authorization: 'Bearer unrelated' } })
        .subscribe({ error: () => fail('public access was blocked') });
      const req = http.expectOne(url);
      expect(req.request.headers.has('Authorization')).toBeFalse();
      req.flush(null);
      for (const call of [
        client.get(url),
        client.post(url + '/other', {}),
        client.post(url + '?token=x', {}),
      ]) {
        call.subscribe({ error: (e) => expect(e.status).toBe(401) });
      }
    }
  });

  it('persists only known destinations through sign-in and removes them after use', () => {
    for (const url of [
      '/dpm?tab=edit',
      '/autogen',
      '/?record=1',
      '/?dpm=12',
      '/drivers',
      '/drivers/8?dpm=2',
      '/users/8?dpm=2',
      '/users/8?tab=dpms&dpm=2',
      '/users/4/reassign?only=8',
      '/users/point-balances',
      '/users/point-balances?email=8',
      '/users/point-balances?delete=4',
      '/users/point-balances?job=58b6907c-7238-45ef-94fe-af86d3b662ce',
      '/users/8?tab=dpms',
      '/approvals?dpm=22',
    ]) {
      auth.remember(url, ['ADMIN']);
      expect(JSON.stringify(sessionStorage)).toContain(url);
    }
    login({ ...account, role: 'ADMIN' });
    expect(auth.destination()).toBe('/approvals?dpm=22');
    expect(sessionStorage.length).toBe(0);
    expect(auth.destination()).toBe('/approvals');
  });

  it('does not persist arbitrary return parameters, origins, fragments, or user input', () => {
    for (const url of [
      '/access#token=abc',
      '//outside.org',
      '/users/1?tab=secret',
      '/drivers?search=private',
      '/drivers/8?dpm=2&dpm=3',
      '/users/4/reassign?only=0',
      '/users/point-balances?email=person@example.org',
      '/users/point-balances?delete=0',
      '/users/point-balances?email=8&delete=4',
      '/users/point-balances?job=invalid',
      '/users/point-balances?job=58b6907c-7238-45ef-94fe-af86d3b662ce&confirmation=SEND',
      '/users/4/reassign?only=8&role=Driver',
      '/approvals?dpm=4&notes=secret',
      '/?dpm=1#secret',
      '/login',
      '/?dpm=0',
      '/users/12;name=aa',
    ]) {
      auth.remember(url, ['ADMIN']);
      expect(sessionStorage.length).withContext(url).toBe(0);
    }
  });

  it('keeps public recovery independent of the current session', () => {
    login();
    client.post(api + '/auth/access/check', {}).subscribe({ error: () => {} });
    const check = http.expectOne(api + '/auth/access/check');
    expect(check.request.headers.has('Authorization')).toBeFalse();
    check.flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isAuthenticated()).toBeTrue();
  });

  it('consumes a valid same-tab return after reload and still checks the owner', () => {
    for (const owner of [2, 99]) {
      sessionStorage.setItem(
        'uts.return',
        JSON.stringify({ owner, path: '/approvals?dpm=15', until: Date.now() + 60000 })
      );
      login();
      expect(auth.destination()).toBe(owner === 2 ? '/approvals?dpm=15' : '/approvals');
      expect(sessionStorage.length).toBe(0);
      auth.logout();
    }
  });

  it('binds an anonymous return after a login reload to the account requiring a password change', () => {
    sessionStorage.setItem(
      'uts.return',
      JSON.stringify({ path: '/?dpm=15', until: Date.now() + 60000 })
    );
    login({ ...account, changeRequired: true });
    expect(auth.destination()).toBe('/passwordChange');
    expect(JSON.parse(sessionStorage.getItem('uts.return')!).owner).toBe(account.accountId);
  });

  it('drops stale, corrupted and unrecognized browser return data', () => {
    login();
    for (const raw of [
      '}',
      JSON.stringify({ path: '/dpm', until: Date.now() - 1 }),
      JSON.stringify({ path: '//example.org', until: Date.now() + 5000 }),
      JSON.stringify({ path: '/dpm?next=foo', until: Date.now() + 5000 }),
    ]) {
      sessionStorage.setItem('uts.return', raw);
      expect(auth.destination()).toBe('/approvals');
      expect(sessionStorage.length).toBe(0);
    }
  });

  for (const task of ['entry', 'review', 'catalog', 'autogen'] as const) {
    it('warns about a signed-in dirty ' + task + ' before following an email link', () => {
      login({ ...account, role: 'ADMIN' });
      auth.rememberTask(task, account.accountId, { id: 1 }, true);
      const warn = listeners.calls.allArgs().find(([name]) => name === 'beforeunload')?.[1];
      const dirty = new Event('beforeunload', { cancelable: true });
      warn(dirty);
      expect(dirty.defaultPrevented).toBeTrue();
      auth.rememberTask(task, account.accountId, { id: 1 }, false);
      const clean = new Event('beforeunload', { cancelable: true });
      warn(clean);
      expect(clean.defaultPrevented).toBeFalse();
    });
  }

  it('warns before a full-page navigation would discard unsent work during recovery', () => {
    login();
    auth.saveDraft(2, { notes: 'do not lose this' });
    auth.interrupt(401);
    const unloaded = new Event('beforeunload', { cancelable: true });
    // Do not dispatch globally: Karma treats a beforeunload as a browser restart.
    const warn = listeners.calls.allArgs().find(([name]) => name === 'beforeunload')?.[1];
    warn(unloaded);
    expect(unloaded.defaultPrevented).toBeTrue();
    login();
    auth.saveDraft(2);
    const clean = new Event('beforeunload', { cancelable: true });
    warn(clean);
    expect(clean.defaultPrevented).toBeFalse();
  });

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
    http.expectNone(api + '/auth/session');
    expect(localStorage.getItem('token')).toBeNull();
    expect(auth.destination()).toBe('/login');
    expect(auth.draft).toBeUndefined();
    login();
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

  for (const task of ['catalog', 'autogen', 'admin'] as const) {
    it('recovers ' + task + ' edits only for the same authorized account', () => {
      const admin = { ...account, role: 'ADMIN' };
      login(admin);
      auth.rememberTask(task, 2, 'private edit', true);
      auth.interrupt(401);
      expect(auth.taskState(task)).toBeUndefined();
      expect(JSON.stringify([sessionStorage, localStorage])).not.toContain('private edit');
      login(admin);
      expect(auth.taskState(task)).toBe('private edit');
      auth.interrupt(401);
      login({ ...admin, accountId: 3 });
      expect(auth.taskState(task)).toBeUndefined();
      expect(auth.unsaved).toBeFalse();
    });
  }

  it('drops catalog drafts and admin-only employee corrections on demotion', () => {
    login({ ...account, role: 'ADMIN' });
    auth.rememberTask('catalog', 2, 'catalog edit', true);
    auth.rememberTask('autogen', 2, 'admin correction', true);
    auth.interrupt(401);
    login({ ...account, role: 'SUPERVISOR' });
    expect(auth.taskState('catalog')).toBeUndefined();
    expect(auth.taskState('autogen')).toBeUndefined();
    expect(auth.unsaved).toBeFalse();
    auth.rememberTask('catalog', 2, 'blocked', true);
    expect(auth.taskState('catalog')).toBeUndefined();
    auth.rememberTask('autogen', 2, 'match', true);
    expect(auth.taskState('autogen')).toBe('match');
  });

  it('resumes the last job reference for its owner and clears it for another admin', () => {
    const admin = { ...account, role: 'ADMIN' };
    const requestId = '58b6907c-7238-45ef-94fe-af86d3b662ce';
    login(admin);
    auth.entered('/users/point-balances', ['ADMIN']);
    completed = '/users/point-balances?job=' + requestId;
    auth.rememberTask('adminJobs', 2, { requestId }, false);
    auth.interrupt(401);
    expect(auth.taskState('adminJobs')).toBeUndefined();
    login(admin);
    expect(auth.destination()).toBe(completed);
    expect(auth.taskState('adminJobs')).toEqual({ requestId });
    auth.entered(completed, ['ADMIN']);
    auth.interrupt(401);
    login({ ...admin, accountId: 3 });
    expect(auth.destination()).toBe('/approvals');
    expect(auth.taskState('adminJobs')).toBeUndefined();
  });

  it('discards private roster context when the same account changes scope', () => {
    login({ ...account, role: 'ADMIN' });
    for (const task of [
      'directory',
      'staffHistory',
      'transfer',
      'balance',
      'adminJobs',
      'admin',
    ] as const) {
      auth.rememberTask(task, 2, { search: 'private' }, false);
      expect(auth.taskState(task)).toEqual({ search: 'private' });
    }
    auth.interrupt(401);
    login({ ...account, role: 'MANAGER' });
    expect(auth.taskState('admin')).toBeUndefined();
    expect(auth.taskState('directory')).toBeUndefined();
    expect(auth.taskState('staffHistory')).toBeUndefined();
    expect(auth.taskState('transfer')).toBeUndefined();
    expect(auth.taskState('balance')).toBeUndefined();
    expect(auth.taskState('adminJobs')).toBeUndefined();
    login({ ...account, role: 'ADMIN' });
    expect(auth.taskState('admin')).toBeUndefined();
    expect(auth.taskState('transfer')).toBeUndefined();
    expect(auth.taskState('balance')).toBeUndefined();
    expect(auth.taskState('adminJobs')).toBeUndefined();
  });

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
