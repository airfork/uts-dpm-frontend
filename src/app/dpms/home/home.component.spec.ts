import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Params, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { HomeComponent } from './home.component';

describe('My DPMs', () => {
  const cutoff = '2026-06-25T16:00:00Z';
  const row = {
    id: 58,
    typeName: 'Covered a shift',
    groupName: 'Coverage',
    points: -1,
    date: '2026-04-30',
    createdAt: cutoff,
    startTime: '2315',
    endTime: '0130',
    block: 'EB3',
    location: 'West garage',
    notes: 'Called in.\nCovered late run.',
    source: 'AutoGen',
    authorName: 'Sam Test',
  };
  const url = environment.baseUrl + '/dpms/';
  const failed = { status: 503, statusText: 'Unavailable' };
  let http: HttpTestingController;
  let fixture: ComponentFixture<HomeComponent>;
  let el: HTMLElement;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const identity = signal({ accountId: 10, role: 'DRIVER', changeRequired: false });

  beforeEach(() => {
    identity.set({ accountId: 10, role: 'DRIVER', changeRequired: false });
    params = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        {
          provide: AuthService,
          useValue: {
            get userData() {
              return identity();
            },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function open(query: Params = {}) {
    params.next(convertToParamMap(query));
    fixture = TestBed.createComponent(HomeComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  }

  function request(path: string) {
    return http.expectOne({ method: 'GET', url: url + path });
  }

  function click(label: string) {
    const button = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === label
    );
    expect(button).withContext(label).toBeDefined();
    button?.click();
    fixture.detectChanges();
  }

  it('keeps the real balance and manager contact for an empty history', () => {
    open();
    request('balance').flush({
      points: 19,
      managerName: 'Lee Test',
      managerEmail: 'lee@example.invalid',
    });
    fixture.detectChanges();
    expect(el.textContent).toContain('+19 pts');
    expect(el.textContent).not.toContain('No recent approved DPMs');
    request('history').flush({ cutoff, rows: [] });
    fixture.detectChanges();
    expect(el.textContent).toContain('No recent approved DPMs');
    expect(el.textContent).toContain('Your balance can include older DPMs.');
    expect(el.querySelector('details')?.open).toBeFalse();
    expect(el.querySelector('details')?.textContent).toMatch(/adjustments.*resets/i);
    expect(el.textContent).toContain('Lee Test');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('mailto:lee@example.invalid');
    expect(el.querySelector('.pager')).toBeNull();
  });

  it('shows authorized rows when balance fails and retries only the balance', () => {
    open({ dpm: '58' });
    request('history').flush({ cutoff, rows: [row] });
    request('balance').flush(null, failed);
    fixture.detectChanges();
    expect(el.textContent).not.toContain('0 pts');
    expect(el.querySelector('.record[aria-expanded=true]')?.textContent).toContain('−1 pt');
    click('Retry balance');
    request('balance').flush({ points: 0 });
    fixture.detectChanges();
    expect(el.textContent).toContain('0 pts');
    expect(el.textContent).toContain(row.notes);
  });

  it('keeps the balance on history failure and resolves the original link after retry', () => {
    open({ dpm: '58' });
    request('balance').flush({ points: -120 });
    request('history').flush(null, failed);
    fixture.detectChanges();
    expect(el.textContent).toContain('−120 pts');
    expect(el.textContent).not.toContain('No recent approved DPMs');
    expect(el.textContent).not.toContain('This record is unavailable.');
    click('Retry history');
    request('history').flush({ cutoff, rows: [row] });
    fixture.detectChanges();
    expect(el.textContent).toContain(row.notes);
  });

  it('uses the unchanged shift day and actual Eastern entered time even at the inclusive cutoff', () => {
    open({ dpm: '58' });
    request('balance').flush({ points: 5 });
    request('history').flush({ cutoff, rows: [row] });
    fixture.detectChanges();
    const selected = el.querySelector('.record[aria-expanded=true]');
    expect(selected).toBe(document.activeElement);
    expect(selected?.getAttribute('aria-label')).toContain('Shift date Apr 30, 2026');
    expect(selected?.textContent).toContain('Entered Jun 25, 2026');
    const detail = el.querySelector('.extra')?.textContent;
    for (const text of [
      'Entered',
      'Jun 25, 2026',
      '12:00',
      'EDT',
      '2315–0130',
      row.location,
      row.notes,
      row.authorName,
      row.source,
      row.groupName,
    ])
      expect(detail).toContain(text);
  });

  it('resolves IDs against the server list, preserves order and rechecks a new link on the same route', () => {
    open({ dpm: '58' });
    const newer = Array.from({ length: 10 }, (_, i) => ({
      ...row,
      id: 10 - i,
      notes: 'Other',
      date: '2026-12-24',
      createdAt: '2026-12-25T03:01:00Z',
    }));
    request('balance').flush({ points: 5 });
    request('history').flush({ cutoff, rows: [...newer, row] });
    fixture.detectChanges();
    expect(el.querySelector('.pager')?.textContent).toContain('11–11 of 11');
    expect(el.querySelector('.record:focus')?.textContent).toContain('DPM-58');
    params.next(convertToParamMap({ dpm: '10' }));
    fixture.detectChanges();
    expect(el.textContent).not.toContain(row.notes);
    request('history').flush({ cutoff, rows: newer.slice(1) });
    fixture.detectChanges();
    expect(el.textContent).toContain('This record is unavailable.');
    expect(el.querySelector('.record[aria-expanded=true]')).toBeNull();
    expect(el.querySelector('.record')?.textContent).toContain('DPM-9');
    expect(el.querySelector('.record')?.textContent).not.toContain('Entered');
    expect(document.activeElement?.textContent).toContain('Back to My DPMs');
  });

  it('does not echo untrusted or ambiguous IDs or choose a substitute', () => {
    open({ dpm: ['58', 'private'] });
    request('balance').flush({ points: 5 });
    request('history').flush({ cutoff, rows: [row] });
    fixture.detectChanges();
    expect(el.textContent).toContain('This record is unavailable.');
    expect(el.textContent).not.toContain('private');
    expect(el.textContent).not.toContain(row.notes);
    expect(el.textContent).toContain('Switch account');
    expect(el.querySelector('.record[aria-expanded=true]')).toBeNull();
  });

  it('conceals private data immediately when the account or session changes', () => {
    open({ dpm: '58' });
    request('balance').flush({ points: 5 });
    request('history').flush({ cutoff, rows: [row] });
    fixture.detectChanges();
    expect(el.textContent).toContain(row.notes);
    identity.update((user) => ({ ...user, accountId: 9 }));
    fixture.detectChanges();
    expect(el.textContent).not.toContain(row.notes);
    expect(el.textContent).not.toContain('+5 pts');
  });

  it('waits for the route and fresh authorization before revealing a clicked row', () => {
    open();
    request('balance').flush({ points: 2 });
    request('history').flush({ cutoff, rows: [row] });
    fixture.detectChanges();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    el.querySelector<HTMLButtonElement>('.record')?.click();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalled();
    expect(el.textContent).not.toContain(row.notes);
    params.next(convertToParamMap({ dpm: '58' }));
    fixture.detectChanges();
    expect(el.textContent).not.toContain(row.notes);
    request('history').flush({ cutoff, rows: [] });
    fixture.detectChanges();
    expect(el.textContent).not.toContain(row.notes);
    expect(el.textContent).toContain('This record is unavailable.');
  });

  it('cancels former reads and rechecks the same owner on a role change', () => {
    open({ dpm: '58' });
    const balance = request('balance');
    const history = request('history');
    identity.update((user) => ({ ...user, role: 'MANAGER' }));
    fixture.detectChanges();
    expect(history.cancelled).toBeTrue();
    expect(balance.cancelled).toBeTrue();
    request('balance').flush({ points: 3 });
    request('history').flush({ cutoff, rows: [row] });
    fixture.detectChanges();
    expect(el.textContent).toContain(row.notes);
    identity.update((user) => ({ ...user, changeRequired: true }));
    fixture.detectChanges();
    expect(el.textContent).not.toContain(row.notes);
    expect(el.textContent).not.toContain('+3 pts');
  });

  it('treats empty response bodies as failed reads, not zero or no matches', () => {
    open();
    request('balance').flush(null);
    request('history').flush(null);
    fixture.detectChanges();
    expect(el.textContent).toContain('Retry balance');
    expect(el.textContent).toContain('Retry history');
    expect(el.textContent).not.toContain('No recent approved DPMs');
    expect(el.textContent).not.toContain('0 pts');
  });
});
