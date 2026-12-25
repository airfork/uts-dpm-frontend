import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormFieldComponent } from './form-field.component';

@Component({
  imports: [FormFieldComponent, ReactiveFormsModule],
  template: `
    <form [formGroup]="form">
      <app-form-field id="block" label="Block" formControlName="block" hint="Five characters" />
      <app-form-field id="start" label="Start" formControlName="start" format="time" />
      <app-form-field id="points" label="Points" formControlName="points" format="points" />
    </form>
  `,
})
class HostComponent {
  readonly form = new FormGroup({
    block: new FormControl('', Validators.required),
    start: new FormControl('', Validators.required),
    points: new FormControl<number | null>(0, Validators.required),
  });
}

function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const field = (name: string) => root.querySelector<HTMLInputElement>('input#' + name)!;
  const enter = (name: string, text: string) => {
    const input = field(name);
    input.value = text;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  };
  return { root, field, enter, fixture, form: fixture.componentInstance.form };
}

describe('Reactive fields', () => {
  it('updates linked errors on touch, correction and reset without duplicate IDs', () => {
    const { root, field, enter, fixture, form } = setup();
    const block = field('block');
    expect(root.querySelectorAll('#block').length).toBe(1);
    expect(block.getAttribute('aria-describedby')).toBe('block-hint');
    form.markAllAsTouched();
    fixture.detectChanges();
    expect(block.getAttribute('aria-invalid')).toBe('true');
    expect(block.getAttribute('aria-describedby')).toContain('block-error');
    expect(root.querySelector('#block-error')?.textContent).toContain('Block is required');
    enter('block', 'A1');
    expect(form.controls.block.value).toBe('A1');
    expect(root.querySelector('#block-error')).toBeNull();
    form.reset();
    fixture.detectChanges();
    expect(block.value).toBe('');
    expect(root.querySelector('#block-error')).toBeNull();
    form.disable();
    fixture.detectChanges();
    expect(block.disabled).toBeTrue();
  });

  it('keeps valid four-digit times and invalidates the previous time on edit', () => {
    const { form, field, enter } = setup();
    for (const time of ['00:05', '0005', '23:15', '2315']) {
      enter('start', time);
      expect(form.controls.start.value).toBe(time.replace(':', ''));
      expect(field('start').value).toBe(time.replace(':', ''));
    }
    for (const time of ['2400', '000', '12:600', '1260', '00:5']) {
      enter('start', time);
      expect(form.controls.start.invalid).toBeTrue();
      expect(field('start').value).toBe(time);
    }
  });

  it('handles zero, explicit signs and both boundaries, rejects fractional and out-of-range points', () => {
    const { form, field, enter } = setup();
    expect(field('points').value).toBe('0');
    for (const points of ['-50', '0', '+50', '−1']) {
      enter('points', points);
      expect(form.controls.points.value).toBe(Number(points.replace('−', '-')));
    }
    for (const points of ['', '-51', '+51', '1.5', '1e1', '5x']) {
      enter('points', points);
      expect(form.controls.points.invalid).toBeTrue();
      expect(form.controls.points.value).toBeNull();
    }
  });
});
