import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Person } from '../../models/roster';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { UserFormComponent } from '../user-form/user-form.component';
import { UsersListComponent } from './users-list.component';

const roster = environment.baseUrl + '/roster';
const people = Array.from({ length: 31 }, (_, i) => ({
  id: i + 1,
  name: i < 2 ? 'Taylor Hill' : 'Staff ' + (i + 1),
  distinguishingLabel: i < 2 ? 'Team ' + (i + 1) : undefined,
  points: i === 0 ? null : -1,
  role: i === 0 ? 'Admin' : i === 1 ? 'Manager' : 'Driver',
  revision: 0,
  assignedToMe: i % 2 === 0,
  managerId: (i % 2) + 1,
  email: 'person' + (i + 1) + '@example.test',
  fullTime: false,
  pending: 2,
  eligible: i === 0,
}));

function managerProjection(data: Person[]) {
  return data.map((row) => {
    const person = { ...row };
    if (person.id === 1) person.role = 'Manager';
    delete person.revision;
    delete person.email;
    delete person.eligible;
    return person;
  });
}

describe('Users and My Drivers directory', () => {
  let fixture: ComponentFixture<UsersListComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let saved: unknown;
  let compact: BehaviorSubject<{ matches: boolean }>;
  let navigate: jasmine.Spy;
  let interrupt: jasmine.Spy;
  const role = signal('ADMIN');
  let rememberTask: jasmine.Spy;
  const rows = () => root.querySelectorAll<HTMLAnchorElement>('a[data-person-id]');
  const link = (id: number) =>
    root.querySelector<HTMLAnchorElement>('[data-person-id="' + id + '"]');
  const button = (label: string) =>
    Array.from(root.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === label || item.getAttribute('aria-label') === label
    )!;
  const input = () => root.querySelector<HTMLInputElement>('#userSearch')!;

  beforeEach(() => {
    compact = new BehaviorSubject<{ matches: boolean }>({ matches: false });
    role.set('ADMIN');
    saved = undefined;
    interrupt = jasmine.createSpy();
    let drafts: unknown;
    rememberTask = jasmine.createSpy().and.callFake((task, _owner, value) => {
      if (task === 'admin') drafts = value;
      else saved = value;
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: BreakpointObserver, useValue: { observe: () => compact } },
        {
          provide: AuthService,
          useValue: {
            get userData() {
              return { accountId: 1, role: role() };
            },
            taskState: (task: string) => (task === 'admin' ? drafts : saved),
            rememberTask,
            interrupt,
          },
        },
        { provide: NotificationService, useValue: { showSuccess: jasmine.createSpy() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
  });
  afterEach(() => http.verify());

  function refresh(data = people) {
    reply(role() === 'MANAGER' ? managerProjection(data) : data);
  }
  function reply(data: Person[]) {
    http.expectOne(roster).flush({ rows: data });
    fixture.detectChanges();
  }
  function mount(data = people) {
    fixture = TestBed.createComponent(UsersListComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
    refresh(data);
  }
  function search(text: string) {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }
  function select(id: string, value: string) {
    const field = root.querySelector<HTMLSelectElement>(id)!;
    field.value = value;
    field.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('withdraws Create and Point balances when a resumed admin gets a manager roster with HTTP 200', () => {
    mount();
    button('Create').click();
    refresh();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    reply(managerProjection(people));
    expect(interrupt).toHaveBeenCalledOnceWith(403);
    expect(root.querySelector('main')).toBeNull();
    expect(saved).toBeNull();
  });

  for (const [description, data] of [
    ['empty', []],
    ['missing self', people.slice(1)],
    ['mixed projections', [people[0], ...managerProjection(people.slice(1))]],
    ['wrong self role', [{ ...people[0], role: 'Manager' }]],
  ] as const) {
    it('rejects an admin search response with ' + description, () => {
      mount();
      search('Taylor');
      reply([...data]);
      expect(interrupt).toHaveBeenCalledOnceWith(403);
      expect(root.querySelector('main')).toBeNull();
      expect(saved).toBeNull();
    });
  }

  it('withdraws My Drivers on receiving an admin projection instead of displaying it', () => {
    role.set('MANAGER');
    mount();
    search('Taylor');
    reply(people);
    expect(interrupt).toHaveBeenCalledOnceWith(403);
    expect(root.querySelector('main')).toBeNull();
    expect(saved).toBeNull();
  });

  it('shows managers only current assignments as history links, without admin controls', () => {
    role.set('MANAGER');
    mount();
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('My Drivers');
    expect(link(1)?.getAttribute('href')).toBe('/drivers/1');
    expect(link(1)?.textContent).toContain('Team 1');
    expect(link(1)?.textContent).toContain('Unavailable');
    expect(link(3)?.textContent).toContain('−1 pt');
    expect(link(2)).toBeNull();
    expect(root.textContent).not.toContain('@example.test');
    expect(
      root.querySelector('app-user-form,app-confirm-box,#roleFilter,#managerFilter')
    ).toBeNull();
    expect(root.querySelector('a[href="/users/point-balances"]')).toBeNull();
  });

  it('rechecks scope on search, drops superseded responses and never navigates with search text', () => {
    role.set('MANAGER');
    mount();
    input().focus();
    search('Taylor');
    expect(link(1)).toBeNull();
    const old = http.expectOne(roster);
    search('Taylor Hill');
    expect(old.cancelled).toBeTrue();
    refresh(people.slice(2));
    expect(document.activeElement).toBe(input());
    expect(root.textContent).toContain('No matches');
    expect(navigate).not.toHaveBeenCalled();
    button('Clear filters').click();
    refresh([]);
    expect(input().value).toBe('');
    expect(root.textContent).toContain('No drivers assigned');
  });

  it('filters the full admin list by role, manager ID, assignment and private email before paging', () => {
    mount();
    expect(rows().length).toBe(10);
    expect(link(1)?.getAttribute('href')).toBe('/users/1');
    select('#roleFilter', 'Driver');
    refresh();
    select('#managerFilter', '1');
    refresh();
    expect(link(1)).toBeNull();
    expect(link(21)).not.toBeNull();
    root.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    refresh();
    search('PERSON31@');
    refresh();
    expect(rows().length).toBe(1);
    expect(link(31)).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(rememberTask).toHaveBeenCalledWith('directory', 1, jasmine.anything(), false);
  });

  it('restores the selected account after Back, reorder and phone reflow without storing roster data', () => {
    mount();
    search('Staff');
    refresh();
    select('[aria-label="Rows per page"]', '25');
    expect(rows().length).toBe(25);
    button('Next page').click();
    fixture.detectChanges();
    link(30)!.click();
    expect(JSON.stringify(saved)).not.toContain('@example.test');
    fixture.destroy();
    compact.next({ matches: true });
    mount([...people].reverse());
    expect(input().value).toBe('Staff');
    expect(rows().length).toBe(10);
    expect(document.activeElement).toBe(link(30));
    compact.next({ matches: false });
    fixture.detectChanges();
    expect(rows().length).toBe(25);
    expect(document.activeElement).toBe(link(30));
  });

  it('rechecks a manager’s new page and restores the focused link after a background refresh', () => {
    role.set('MANAGER');
    mount();
    button('Next page').click();
    fixture.detectChanges();
    expect(link(23)).toBeNull();
    const current = people.filter((row) => row.id !== 23);
    refresh(current);
    expect(link(23)).toBeNull();
    expect(document.activeElement).toBe(link(21));
    link(25)!.focus();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    fixture.detectChanges();
    refresh(current);
    expect(document.activeElement).toBe(link(25));
    select('[aria-label="Rows per page"]', '25');
    refresh(current.slice(2));
    expect(link(1)).toBeNull();
    expect(rows().length).toBe(14);
  });

  it('does not substitute a different row if the account left the roster', () => {
    role.set('MANAGER');
    mount();
    link(1)!.click();
    fixture.destroy();
    mount(people.slice(2));
    expect(link(1)).toBeNull();
    expect(root.textContent).toContain('no longer');
    expect(document.activeElement).toBe(input());
  });

  it('rechecks restored pages and removes private data on failure and role change', () => {
    mount();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    http.expectOne(roster).flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(rows().length).toBe(0);
    expect(root.textContent).not.toContain('Taylor');
    button('Retry').click();
    refresh();
    expect(link(1)).not.toBeNull();
    role.set('DRIVER');
    fixture.detectChanges();
    expect(root.querySelector('main')).toBeNull();
  });

  it('offers a create draft after a fresh roster and rechecks the selected manager', () => {
    mount();
    button('Create').click();
    refresh();
    const form = () =>
      fixture.debugElement.query(By.directive(UserFormComponent)).componentInstance;
    form().userFormGroup.patchValue({ firstname: 'Unsaved', managerId: 1, fullTime: true });
    fixture.destroy();
    mount();
    button('Resume creating user').click();
    fixture.detectChanges();
    expect(root.querySelector('app-user-form')).toBeNull();
    refresh(people.map((row) => ({ ...row, eligible: row.id === 2 })));
    expect(form().firstname.value).toBe('Unsaved');
    expect(form().userFormGroup.value.fullTime).toBeTrue();
    expect(form().userFormGroup.value.managerId).toBeNull();
    expect(form().isButtonDisabled()).toBeTrue();
    expect(root.textContent).toContain('Choose a manager again');
  });

  it('retains the creation choices during refresh and discards them on access loss', () => {
    mount();
    button('Create').click();
    fixture.detectChanges();
    const form = fixture.debugElement.query(By.directive(UserFormComponent)).componentInstance;
    expect(form.managerOptions.length).toBe(1);
    refresh();
    form.accessLost.emit();
    fixture.detectChanges();
    expect(root.querySelector('app-user-form')).toBeNull();
    expect(root.textContent).not.toContain('Taylor');
    expect(root.querySelector('a[href="/"]')).not.toBeNull();
  });

  it('links to bulk jobs without passing directory filters or exposing direct operations', () => {
    mount();
    search('Taylor');
    refresh();
    expect(root.querySelector('a[href="/users/point-balances"]')?.textContent?.trim()).toBe(
      'Point balances'
    );
    expect(button('Actions')).toBeUndefined();
    expect(root.querySelector('app-confirm-box')).toBeNull();
  });

  it('gives creation eligible IDs only', () => {
    mount();
    button('Create').click();
    refresh();
    const form = fixture.debugElement.query(By.directive(UserFormComponent));
    expect(form.componentInstance.managerOptions).toEqual([
      { id: 1, label: 'Taylor Hill', detail: 'Team 1' },
    ]);
  });
});
