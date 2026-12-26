import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { ErrorService } from '../../services/error.service';
import { AuthService } from '../../services/auth.service';
import { EditDpmsComponent } from './edit-dpms.component';

const base = {
  revision: 7,
  groups: [
    {
      id: 1,
      name: 'Safety',
      types: [
        { id: 11, name: 'Custom', points: 1, colorId: 5 },
        { id: 12, name: 'Missed radio', points: -1 },
      ],
    },
    { id: 2, name: 'Service', types: [{ id: 21, name: 'Custom', points: 1 }] },
  ],
  colors: [{ id: 5, name: 'Green', code: '5', hex: '#009900', active: true }],
  orphans: [],
};
const url = environment.baseUrl + '/dpms/catalog';
const requests = url + '/requests';

describe('DPM types', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<EditDpmsComponent>;
  let task: unknown;
  const visible = () => fixture.nativeElement.textContent;
  const button = (name: string) =>
    Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === name
    )!;
  const click = (name: string) => {
    button(name).click();
    fixture.detectChanges();
  };
  const field = (id: string, value: string) => {
    const input = fixture.nativeElement.querySelector('#' + id);
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    fixture.detectChanges();
  };
  const open = (saved: unknown[] = [], current: unknown = base) => {
    fixture = TestBed.createComponent(EditDpmsComponent);
    fixture.detectChanges();
    http.expectOne(url).flush(current as object);
    http.expectOne(requests).flush(saved as object[]);
    fixture.detectChanges();
  };
  const stage = () => {
    click('Edit Custom in Safety');
    field('points', '0');
    click('Stage changes');
    click('Review changes');
  };
  beforeEach(() => {
    task = undefined;
    TestBed.configureTestingModule({
      imports: [EditDpmsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ErrorService, useValue: {} },
        {
          provide: AuthService,
          useValue: {
            userData: { accountId: 7, role: 'ADMIN' },
            rememberTask: (_: string, _id: number, v: unknown) => (task = v),
            taskState: () => task,
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('stages a move through explicit position controls and preserves the mapped ID', () => {
    open();
    click('Edit Custom in Safety');
    field('group', '1');
    field('position', '1');
    click('Stage changes');
    expect(visible()).toContain('already');
    field('name', 'Special');
    click('Stage changes');
    expect(button('Edit Special in Service').textContent).toContain('Green');
    click('Review changes');
    click('Save changes');
    const register = http.expectOne(requests);
    expect(register.request.body.input.base).toEqual(base);
    expect(register.request.body.input.groups[1].types[0]).toEqual({
      id: 11,
      name: 'Special',
      points: 1,
      colorId: 5,
    });
  });

  it('keeps rapid form changes made before the next render', () => {
    open();
    click('Edit Custom in Safety');
    field('points', '51');
    click('Stage changes');
    // A phone keyboard and a native selector can both fire before a render.
    for (const [id, value] of [
      ['name', 'Coverage'],
      ['points', '-50'],
      ['group', '1'],
      ['position', '1'],
    ]) {
      const input = fixture.nativeElement.querySelector('#' + id);
      input.value = value;
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    }
    click('Stage changes');
    expect(button('Edit Coverage in Service')?.textContent).toContain('50');
  });

  it('validates whole points including both bounds and requires explicit sign confirmation', () => {
    open();
    click('Edit Custom in Safety');
    for (const p of ['', '-51', '+51', '1.5', '2e0']) {
      field('points', p);
      click('Stage changes');
      expect(visible()).toContain('whole number');
    }
    field('points', '+50');
    click('Stage changes');
    click('Edit Custom in Safety');
    field('points', '-50');
    click('Stage changes');
    click('Review changes');
    expect(visible()).toContain('Confirm point sign changes');
    expect(button('Save changes').disabled).toBeTrue();
    fixture.nativeElement.querySelector('input[type=checkbox]').click();
    fixture.detectChanges();
    expect(button('Save changes').disabled).toBeFalse();
  });

  it('shows lost mappings and warns about stopping AutoGen, then allows undo', () => {
    open();
    click('Edit group Safety');
    click('Remove group');
    click('Review changes');
    expect(visible()).toContain('Green');
    expect(visible()).toContain('+1 pt');
    expect(visible()).toContain('AutoGen will stop');
    click('Back to editing');
    click('Undo');
    expect(button('Edit Custom in Safety')).toBeTruthy();
  });

  it('uses the reviewed UUID once and recovers from a lost execute response', () => {
    open();
    stage();
    click('Save changes');
    const reg = http.expectOne(requests);
    const command = { ...reg.request.body, status: 'REGISTERED' };
    const id = requests + '/' + command.requestId;
    reg.flush(command);
    http.expectOne(id + '/execute').error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(visible()).toContain('unconfirmed');
    click('Check status');
    http.expectOne(id).flush({
      ...command,
      status: 'APPLIED',
      resolvedAt: '2026-12-25T16:00:00Z',
      result: { ...base, revision: 8, groups: command.input.groups },
    });
    fixture.detectChanges();
    expect(visible()).toContain('DPM types saved.');
    http.expectOne(id + '/ack').flush(null);
  });

  it('never submits a recovered registration automatically or writes through a stale catalog', () => {
    open();
    stage();
    click('Save changes');
    const reg = http.expectOne(requests);
    const command = { ...reg.request.body, status: 'REGISTERED' };
    reg.error(new ProgressEvent('error'));
    fixture.destroy();
    open([command]);
    expect(visible()).toContain(command.requestId);
    http.expectNone(requests + '/' + command.requestId + '/execute');
  });

  it('restores unsent work and reapplies a staged change without overwriting a concurrent edit', () => {
    open();
    stage();
    fixture.destroy();
    const latest = structuredClone(base);
    latest.revision++;
    latest.groups[1].name = 'New service';
    open([], latest);
    expect(visible()).toContain('DPM types changed');
    expect(visible()).toContain('New service');
    click('Reapply changes');
    expect(button('Edit Custom in New service')).toBeTruthy();
    expect(button('Edit Custom in Safety').textContent).toContain('0 pts');
    expect(button('Save changes')).toBeUndefined();
  });

  it('compares registered data by content even when fields are reordered on new groups', () => {
    open();
    click('Add group');
    field('name', 'Operations');
    click('Stage changes');
    click('Add type to Operations');
    field('name', 'Radio');
    field('points', '-4');
    click('Stage changes');
    click('Review changes');
    click('Save changes');
    const reg = http.expectOne(requests);
    const receipt = structuredClone(reg.request.body);
    const { name, types } = receipt.input.groups[2];
    expect(receipt.input.groups[2].id).toBeUndefined();
    receipt.input.groups[2] = { name, types };
    reg.flush({ ...receipt, status: 'REGISTERED' });
    http.expectOne(requests + '/' + receipt.requestId + '/execute');
  });

  it('keeps a local draft after another tab saves its own registered edit', () => {
    open();
    stage();
    fixture.destroy();
    const groups = structuredClone(base.groups);
    groups[1].name = 'New group';
    const receipt = {
      requestId: crypto.randomUUID(),
      status: 'REGISTERED',
      input: { revision: base.revision, groups, base },
    };
    open([receipt]);
    click('Check status');
    http
      .expectOne(requests + '/' + receipt.requestId)
      .flush({ ...receipt, status: 'APPLIED', result: { ...base, groups, revision: 8 } });
    http.expectOne(requests + '/' + receipt.requestId + '/ack').flush(null);
    fixture.detectChanges();
    expect(visible()).toContain('DPM types changed');
    click('Reapply changes');
    expect(button('Edit Custom in New group')).toBeTruthy();
    expect(button('Edit Custom in Safety').textContent).toContain('0 pts');
  });

  it('retries only the original registration on a missing reply, then cancels it without executing', () => {
    open();
    stage();
    click('Save changes');
    const reg = http.expectOne(requests);
    const id = requests + '/' + reg.request.body.requestId;
    reg.error(new ProgressEvent('error'));
    fixture.detectChanges();
    click('Check status');
    http.expectOne(id).flush(null, { status: 404, statusText: 'No receipt' });
    fixture.detectChanges();
    click('Retry registration');
    const retry = http.expectOne(requests);
    expect(retry.request.body).toEqual(reg.request.body);
    retry.flush({ ...reg.request.body, status: 'REGISTERED' });
    fixture.detectChanges();
    click('Cancel save');
    http
      .expectOne(id + '/cancel')
      .flush({ ...reg.request.body, status: 'REJECTED', reason: 'CANCELED' });
    http.expectOne(id + '/ack').flush(null);
    fixture.detectChanges();
    expect(button('Edit Custom in Safety').textContent).toContain('0 pts');
  });

  it('withdraws execution of a recovered registration when changes are already known and supports cancel and reapply', () => {
    const groups = structuredClone(base.groups);
    groups[0].name = 'Updated safety';
    const command = {
      requestId: crypto.randomUUID(),
      input: { base, groups, revision: 7 },
      status: 'REGISTERED',
    };
    const current = structuredClone(base);
    current.revision = 8;
    current.groups[1].name = 'New service';
    open([command], current);
    expect(button('Review saved changes')).toBeUndefined();
    expect(visible()).toContain('changed since this review');
    click('Cancel save');
    http
      .expectOne(requests + '/' + command.requestId + '/cancel')
      .flush({ ...command, status: 'REJECTED', reason: 'CANCELED' });
    http.expectOne(requests + '/' + command.requestId + '/ack').flush(null);
    fixture.detectChanges();
    click('Reapply changes');
    expect(button('Edit group Updated safety')).toBeTruthy();
    expect(button('Edit group New service')).toBeTruthy();
  });

  it('restores the exact in-progress editor and clears staged changes only on deliberate discard', () => {
    open();
    click('Edit Missed radio in Safety');
    field('name', 'Shift incident');
    field('points', '-12');
    field('group', '1');
    field('position', '2');
    fixture.destroy();
    open();
    expect(fixture.nativeElement.querySelector('#name').value).toBe('Shift incident');
    expect(fixture.nativeElement.querySelector('#group').value).toBe('1');
    expect(fixture.nativeElement.querySelector('#position').value).toBe('2');
    click('Stage changes');
    click('Discard');
    click('Keep editing');
    expect(button('Edit Shift incident in Service').textContent).toContain('−12 pts');
    click('Discard');
    click('Discard changes');
    expect(button('Edit Missed radio in Safety')).toBeTruthy();
    expect(button('Review changes')).toBeUndefined();
  });

  it('declines an apparently matching registration that silently reorders the reviewed types', () => {
    open();
    stage();
    click('Save changes');
    const reg = http.expectOne(requests);
    const { requestId, input } = structuredClone(reg.request.body);
    input.groups[0].types.reverse();
    reg.flush({ requestId, input, status: 'REGISTERED' });
    fixture.detectChanges();
    http.expectNone(requests + '/' + requestId + '/execute');
    expect(button('Check status')).toBeTruthy();
  });
});
