import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ServiceDateComponent } from './service-date.component';
import { EASTERN_TODAY, easternDay, shiftDay } from './service-day';

@Component({
  imports: [ReactiveFormsModule, ServiceDateComponent],
  template: '<app-service-date [formControl]="day" />',
})
class HostComponent {
  readonly day = new FormControl('2028-02-29');
}

describe('Eastern service dates', () => {
  it('uses the Eastern midnight before and after both clock changes', () => {
    for (const [instant, expected] of [
      ['2026-03-08T04:59Z', '2026-03-07'],
      ['2026-03-08T05:00Z', '2026-03-08'],
      ['2026-03-09T04:00Z', '2026-03-09'],
      ['2026-11-01T04:00Z', '2026-11-01'],
      ['2026-11-02T04:59Z', '2026-11-01'],
      ['2026-11-02T05:00Z', '2026-11-02'],
    ]) {
      expect(easternDay(new Date(instant))).toBe(expected);
    }
    expect(shiftDay('2026-03-09', -1)).toBe('2026-03-08');
    expect(shiftDay('2026-11-02', -1)).toBe('2026-11-01');
    expect(shiftDay('2026-01-01', -1)).toBe('2025-12-31');
  });

  function setup() {
    let currentDay = '2026-03-08';
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: EASTERN_TODAY, useValue: () => currentDay }],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const field = element.querySelector('input')!;
    const day = fixture.componentInstance.day;
    function type(value: string) {
      field.value = value;
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }
    return { fixture, day, element, field, type, advance: () => (currentDay = '2026-03-09') };
  }

  it('withdraws the previous value immediately and distinguishes bad input from an optional blank', () => {
    const { day, field, type } = setup();
    expect(field.value).toBe('02/29/2028');
    for (const invalid of ['02/29/20', '02/29/2027', '04/31/2026', '12/01/yyyy', '02/01/0000']) {
      type(invalid);
      expect(day.value).toBeNull();
      expect(day.hasError('serviceDate')).toBeTrue();
      expect(field.value).toBe(invalid);
    }
    type('12/31/2026');
    expect(day.value).toBe('2026-12-31');
    expect(day.valid).toBeTrue();
    type('');
    expect(day.value).toBeNull();
    expect(day.valid).toBeTrue();
  });

  it('can start disabled before the view has been initialized', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.day.disable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input').disabled).toBeTrue();
  });

  it('respects parent validation, reset and disabled state', () => {
    const { fixture, day, element, field, type } = setup();
    day.setValidators(Validators.required);
    day.reset();
    day.markAllAsTouched();
    fixture.detectChanges();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(element.querySelector('.error')?.textContent).toContain('required');
    type('01/01/2027');
    expect(field.getAttribute('aria-invalid')).toBe('false');
    day.reset();
    day.disable();
    fixture.detectChanges();
    expect(field.value).toBe('');
    expect(field.disabled).toBeTrue();
    expect(element.querySelector('button')?.disabled).toBeTrue();
  });

  it('reads the day at selection time and never overwrites a prior value on rollover', () => {
    const { fixture, day, element, advance } = setup();
    element.querySelector('button')!.click();
    fixture.detectChanges();
    advance();
    expect(day.value).toBe('2028-02-29');
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Yesterday')!
      .click();
    expect(day.value).toBe('2026-03-08');
    expect(day.touched).toBeTrue();
  });
});
