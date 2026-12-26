import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { BehaviorSubject } from 'rxjs';
import { landingFor, Roles } from '../../auth/roles.types';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NavbarComponent } from './navbar.component';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { DPM_ROUTES } from '../../dpms/dpms.routes';
import { USERS_ROUTES } from '../../users/users.routes';

describe('NavbarComponent', () => {
  const role = signal('ADMIN');
  const logout = jasmine.createSpy('logout');
  const showInfo = jasmine.createSpy('showInfo');
  let fixture: ComponentFixture<NavbarComponent>;
  let host: HTMLElement;
  let router: Router;
  const viewport = new BehaviorSubject<BreakpointState>({ matches: false, breakpoints: {} });
  let savedTheme: string | null;

  beforeEach(() => {
    savedTheme = document.documentElement.getAttribute('data-theme');
    spyOn(localStorage, 'getItem').and.returnValue('light');
    spyOn(localStorage, 'setItem');
    viewport.next({ matches: false, breakpoints: {} });
    role.set('ADMIN');
    logout.calls.reset();
    logout.and.returnValue(true);
    showInfo.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        { provide: BreakpointObserver, useValue: { observe: () => viewport } },
        provideRouter([{ path: '**', children: [] }]),
        {
          provide: AuthService,
          useValue: {
            logout,
            get userData() {
              return { name: 'Dana Miller', username: 'dana@example.org', role: role() };
            },
          },
        },
        { provide: NotificationService, useValue: { showInfo } },
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(NavbarComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
    else document.documentElement.removeAttribute('data-theme');
  });

  function button(label: string) {
    return Array.from(host.querySelectorAll('button')).find(
      (element) => (element.getAttribute('aria-label') || element.textContent.trim()) === label
    )!;
  }

  function click(label: string) {
    const trigger = button(label);
    trigger.click();
    fixture.detectChanges();
    return trigger;
  }

  const staff = ['New DPM', 'AutoGen'];
  const review = [...staff, 'Approvals', 'Exports'];
  for (const [current, labels] of Object.entries({
    DRIVER: ['My DPMs'],
    SUPERVISOR: staff,
    MANAGER: [...staff, 'Approvals', 'My Drivers', 'Exports'],
    ADMIN: [...review, 'Administration'],
    ANALYST: [...staff, 'Exports'],
  })) {
    it('exposes only available tasks in order for ' + current, () => {
      role.set(current);
      fixture.detectChanges();
      expect(
        Array.from(host.querySelectorAll('nav a, nav button')).map((el) => el.textContent?.trim())
      ).toEqual(labels);
      click('Account');
      expect(host.textContent).toContain('Dana Miller');
      expect(host.textContent).toContain('dana@example.org');
      expect(host.textContent).toContain(current[0] + current.slice(1).toLowerCase());
      expect(host.querySelector('a[href="/"]')?.textContent?.trim()).toBe('My DPMs');
      expect(host.querySelectorAll('a[href="/"]').length).toBe(1);
    });
  }

  it('retains the active task and all permitted destinations on a compact screen', async () => {
    viewport.next({
      matches: true,
      breakpoints: { '(max-width: 56rem)': true, '(max-width: 37rem)': true },
    });
    await router.navigateByUrl('/dpm?tab=edit');
    fixture.detectChanges();
    expect(host.querySelector('nav')?.textContent).toContain('DPM types');
    expect(host.querySelector('nav a')).toBeNull();
    click('Menu');
    expect(host.querySelector('nav [aria-current]')?.textContent?.trim()).toBe('DPM types');
    expect(host.querySelectorAll('nav a').length).toBe(7);
    expect(host.querySelector('nav a[href="/users/point-balances"]')).toBeTruthy();
    click('Account');
    expect(host.querySelector('nav a')).toBeNull();
    expect(button('Sign out')).toBeDefined();
  });

  it('activates the correct task on each fresh landing', async () => {
    const landings: Record<Roles, string> = {
      ADMIN: 'Approvals',
      MANAGER: 'Approvals',
      SUPERVISOR: 'New DPM',
      DRIVER: 'My DPMs',
      ANALYST: 'Exports',
    };
    for (const current of Object.keys(landings) as Roles[]) {
      role.set(current);
      await router.navigateByUrl(landingFor(current));
      fixture.detectChanges();
      expect(host.querySelector('nav [aria-current]')?.textContent?.trim()).toBe(landings[current]);
    }
  });

  it('uses the old bookmarks and rechecks access when only the DPM tab changes', () => {
    const pages = DPM_ROUTES[0].children!;
    expect(pages.map((page) => page.path)).toEqual(
      jasmine.arrayContaining(['', 'dpm', 'autogen', 'datagen', 'approvals'])
    );
    expect(pages.find((page) => page.path === 'dpm')?.runGuardsAndResolvers).toBe(
      'paramsOrQueryParamsChange'
    );
    expect(
      USERS_ROUTES[0].children?.find((page) => page.path === ':id')?.data?.['allowedRoles']
    ).toEqual(['ADMIN']);
    click('Administration');
    for (const [href, label] of Object.entries({
      '/dpm': 'New DPM',
      '/dpm?tab=edit': 'DPM types',
      '/datagen': 'Exports',
      '/autogen': 'AutoGen',
      '/users': 'Users',
      '/users/point-balances': 'Point balances',
      '/approvals': 'Approvals',
    }))
      expect(host.querySelector('a[href="' + href + '"]')?.textContent?.trim()).toBe(label);
  });

  it('distinguishes the edit tab from entry and highlights administration on deep links', async () => {
    for (const [url, label] of [
      ['/dpm?tab=new', 'New DPM'],
      ['/dpm?tab=edit', 'DPM types'],
      ['/users/42', 'Users'],
      ['/users/point-balances?delete=42', 'Point balances'],
      ['/datagen', 'Exports'],
    ]) {
      await router.navigateByUrl(url);
      fixture.detectChanges();
      if (['Users', 'Point balances', 'DPM types'].includes(label)) click('Administration');
      expect(
        Array.from(host.querySelectorAll('[aria-current="page"]')).map((el) =>
          el.textContent?.trim()
        )
      ).toEqual([label]);
    }
  });

  it('guards point balances before profile matching and rechecks query-only changes', () => {
    const pages = USERS_ROUTES[0].children!;
    const index = pages.findIndex((page) => page.path === 'point-balances');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(pages.findIndex((page) => page.path === ':id'));
    expect(pages[index]?.data?.['allowedRoles']).toEqual(['ADMIN']);
    expect(pages[index]?.runGuardsAndResolvers).toBe('paramsOrQueryParamsChange');
  });

  it('closes on Escape with focus restored, outside click and role loss', () => {
    const trigger = click('Account');
    button('Sign out').focus();
    button('Sign out').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    click('Account');
    document.body.click();
    fixture.detectChanges();
    expect(button('Sign out')).toBeUndefined();
    click('Administration');
    role.set('DRIVER');
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Users');
  });

  it('honors cancelled sign out, then navigates on confirmed sign out', async () => {
    logout.and.returnValue(false);
    click('Account');
    click('Sign out');
    expect(logout).toHaveBeenCalled();
    expect(router.url).toBe('/');
    logout.and.returnValue(true);
    if (!button('Sign out')) click('Account');
    click('Sign out');
    await fixture.whenStable();
    expect(router.url).toBe('/login');
    expect(showInfo).toHaveBeenCalled();
  });

  it('offers a separate persistent theme choice', () => {
    click('Switch to dark mode');
    expect(localStorage.setItem).toHaveBeenCalledWith('theme', 'dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    click('Switch to light mode');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });
});
