import { Component, input, forwardRef, inject, Injector, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  NgControl,
  ValidationErrors,
  Validator,
  Validators,
} from '@angular/forms';

const clock = /^(?:[01]\d|2[0-3]):?[0-5]\d$/;

function parsePoints(text: string): number | null {
  const normalized = text.replace('−', '-');
  if (!/^[+-]?\d+$/.test(normalized)) return null;
  const amount = Number(normalized);
  return Math.abs(amount) <= 50 ? amount : null;
}

type FieldValue = string | number | null;

@Component({
  selector: 'app-form-field',
  templateUrl: './form-field.component.html',
  standalone: true,
  host: { '[attr.id]': 'null' },
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => FormFieldComponent), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => FormFieldComponent), multi: true },
  ],
})
export class FormFieldComponent implements ControlValueAccessor, Validator, OnInit {
  label = input('');
  hint = input('');
  required = input(false);
  type = input('text');
  format = input<'text' | 'time' | 'points'>('text');
  placeholder = input('');
  id = input.required<string>();
  maxLength = input<number>();

  private readonly injector = inject(Injector);
  private ngControl: NgControl | null = null;
  value = signal('');
  disabled = signal(false);
  touched = signal(false);
  onChange: (value: FieldValue) => void = () => {};
  onTouched: () => void = () => {};

  ngOnInit(): void {
    // Resolve after Angular has finished constructing the control and its accessors.
    this.ngControl = this.injector.get(NgControl, null, { self: true });
  }

  isRequired(): boolean {
    return this.required() || !!this.ngControl?.control?.hasValidator(Validators.required);
  }

  hasError(): boolean {
    const control = this.ngControl?.control;
    return !!control?.invalid && (control.touched || (control.dirty && this.format() !== 'time'));
  }

  errorMessage(): string {
    const errors = this.ngControl?.control?.errors;
    if (!errors || !this.hasError()) return '';
    if (errors['unsupportedCharacter']) return errors['unsupportedCharacter'];
    if (errors['time']) return 'Enter a time from 0000 to 2359.';
    if (errors['points']) return 'Enter a whole number from −50 to +50.';
    if (errors['required']) return this.label() + ' is required';
    if (errors['email']) return 'Please enter a valid email';
    if (errors['minlength'])
      return 'Minimum ' + errors['minlength'].requiredLength + ' characters required';
    if (errors['maxlength'])
      return 'Maximum ' + errors['maxlength'].requiredLength + ' characters allowed';
    return 'Invalid input';
  }

  validate(control: AbstractControl): ValidationErrors | null {
    // An incomplete edit publishes null. Retain its text and specific error until corrected.
    const value = control.value ?? this.value();
    if (value === '') return null;
    if (this.format() === 'time' && !clock.test(String(value))) return { time: true };
    if (this.format() === 'points' && parsePoints(String(value)) === null) return { points: true };
    return null;
  }

  writeValue(value: unknown): void {
    this.value.set(String(value ?? ''));
    this.touched.set(false);
  }

  registerOnChange(fn: (value: FieldValue) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.value.set(text);
    switch (this.format()) {
      case 'time':
        this.onChange(clock.test(text) ? text.replace(':', '') : null);
        break;
      case 'points':
        this.onChange(parsePoints(text));
        break;
      default:
        this.onChange(text);
    }
  }

  onBlur(): void {
    if (this.format() === 'time' && clock.test(this.value())) {
      this.value.update((text) => text.replace(':', ''));
    }
    this.touched.set(true);
    this.onTouched();
  }
}
