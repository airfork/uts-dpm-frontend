import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of } from 'rxjs';
import { ManualReceipt, Submission } from '../../models/manual';
import { AuthService, DpmDraft } from '../../services/auth.service';
import { DpmService } from '../../services/dpm.service';
import { ManualService } from '../../services/manual.service';
import { UserService } from '../../services/user.service';
import { NewDpmComponent } from './new-dpm.component';

describe('New DPM', () => {
  let fixture: ComponentFixture<NewDpmComponent>;
  let submit: jasmine.Spy;
  let outstanding: ManualReceipt[];
  let cancelled: ManualReceipt;

  function revisit() {
    fixture.destroy();
    fixture = TestBed.createComponent(NewDpmComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    submit = jasmine.createSpy('submit').and.returnValue(NEVER);
    outstanding = [];
    let draft: DpmDraft | undefined;
    const group = {
      id: '1',
      groupName: 'Service',
      active: true,
      revision: 0,
      dpms: [{ id: 2, active: true, revision: 0, name: 'Late', points: -1 }],
    };
    TestBed.configureTestingModule({
      imports: [NewDpmComponent],
      providers: [
        {
          provide: AuthService,
          useValue: {
            userData: { accountId: 1 },
            taskState: () => undefined,
            rememberTask: () => {},
            get draft() {
              return draft;
            },
            saveDraft: (_owner: number, value?: DpmDraft) => (draft = value),
          },
        },
        { provide: UserService, useValue: { getUserNames: () => of([{ id: 3, name: 'Alex' }]) } },
        { provide: DpmService, useValue: { getDpmGroups: () => of([group]) } },
        {
          provide: ManualService,
          useValue: {
            outstanding: () => of([...outstanding]),
            submit,
            cancel: () => of(cancelled),
            acknowledge: () => of(undefined),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(NewDpmComponent);
    fixture.detectChanges();
    fixture.componentInstance.draft.form.patchValue({
      recipientId: 3,
      typeId: 2,
      startTime: '0600',
      endTime: '1000',
      block: '11',
      location: 'OFF',
      notes: '',
    });
    fixture.detectChanges();
  });

  it('restores Go back immediately but keeps an old cancellation out of a fresh draft', () => {
    const component = fixture.componentInstance;
    const duplicate: ManualReceipt = { ...component.draft.freeze()!, status: 'DUPLICATE' };
    cancelled = { ...duplicate, status: 'REJECTED', reason: 'CANCELLED' };
    outstanding = [cancelled];
    component.open(duplicate);
    component.cancel(duplicate);
    fixture.detectChanges();
    expect(component.draft.form.dirty).toBeTrue();
    expect(component.draft.form.controls.block.value).toBe('11');

    component.draft.form.controls.block.setValue('12');
    submit.and.callFake((row: Submission) => of({ ...row, status: 'APPLIED' }));
    component.submit();
    expect(component.selected()?.input.block).toBe('12');
    component.acknowledge(component.selected()!);

    const fresh = revisit();
    expect(fresh.draft.form.pristine).toBeTrue();
    expect(fresh.draft.form.controls.block.value).toBe('');
    expect(fresh.selected()).toBeUndefined();
    expect(fresh.receipts()).toEqual([cancelled]);
    const page: HTMLElement = fixture.nativeElement;
    const click = (label: string) => {
      Array.from(page.querySelectorAll('button'))
        .find((b) => b.textContent?.trim() === label)!
        .click();
      fixture.detectChanges();
    };
    click('View submission');
    click('Edit DPM');
    expect(fresh.draft.form.controls.block.value).toBe('11');
    click('Clear draft');
    expect(revisit().draft.form.pristine).toBeTrue();
  });

  it('still opens an outstanding send ahead of a newer rejection', () => {
    const applied: ManualReceipt = {
      ...fixture.componentInstance.draft.freeze()!,
      status: 'APPLIED',
    };
    outstanding = [applied, { ...applied, requestId: 'other', status: 'REJECTED' }];
    expect(revisit().selected()).toEqual(applied);
  });

  for (const field of ['block', 'location', 'notes'] as const) {
    it('keeps invalid ' + field + ' editable with a linked error until corrected', () => {
      const component = fixture.componentInstance;
      const page: HTMLElement = fixture.nativeElement;
      const input = page.querySelector<HTMLInputElement | HTMLTextAreaElement>('#' + field)!;
      for (const character of ['\0', '\ud800', '\udfff']) {
        input.value = 'A' + character + 'B';
        input.dispatchEvent(new Event('input'));
        component.submit();
        fixture.detectChanges();

        expect(submit).not.toHaveBeenCalled();
        expect(component.receipts()).toEqual([]);
        expect(component.draft.form.controls[field].value).toBe('A' + character + 'B');
        expect(input.getAttribute('aria-invalid')).toBe('true');
        const error = page.querySelector('#' + field + '-error');
        expect(error?.textContent).toMatch(/retype/i);
        expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(field + '-error');
      }

      input.value = 'A🚍B';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(input.getAttribute('aria-invalid')).toBe('false');
      expect(page.querySelector('#' + field + '-error')).toBeNull();
      component.submit();
      expect(submit).toHaveBeenCalledTimes(1);
      expect(component.selected()?.input[field]).toBe('A🚍B');
    });
  }
});
