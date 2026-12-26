import { Component, input, model } from '@angular/core';
import { FormControl, ReactiveFormsModule, ValidatorFn } from '@angular/forms';

export const tooLongMessage =
  'Shorten your password. Some characters, like emoji, take more space.';

export const passwordLength: ValidatorFn = ({ value }) => {
  if (!value) return null;
  if (!value.trim()) return { blank: true };
  if (Array.from(value).length < 8) return { minlength: true };
  return new TextEncoder().encode(value).length > 72 ? { tooLong: true } : null;
};

@Component({
  selector: 'app-password-field',
  imports: [ReactiveFormsModule],
  template: `
    <label [for]="fieldId()">{{ label() }}</label>
    <div>
      <input
        class="control"
        [id]="fieldId()"
        [type]="visible() ? 'text' : 'password'"
        [autocomplete]="autocomplete()"
        [formControl]="control()"
        [readOnly]="busy()"
        required
        spellcheck="false"
        autocapitalize="none"
        [attr.aria-invalid]="!!error()"
        [attr.aria-describedby]="fieldId() + '-help'"
      />
      <button
        class="action icon"
        type="button"
        (click)="visible.set(!visible())"
        [attr.aria-label]="'Toggle ' + label().toLowerCase() + ' visibility'"
        [attr.aria-pressed]="visible()"
        [attr.aria-controls]="fieldId()"
      >
        <i aria-hidden="true" [class]="visible() ? 'pi pi-eye-slash' : 'pi pi-eye'"></i>
      </button>
    </div>
    <div [id]="fieldId() + '-help'">
      @if (fieldId() === 'newPassword') {
        <p class="muted">Use at least 8 characters.</p>
      }
      <p class="error" aria-live="polite">{{ error() }}</p>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    div {
      position: relative;
    }
    input.control {
      padding-right: calc(var(--target) + var(--space-2));
    }
    button {
      position: absolute;
      top: 50%;
      right: 1px;
      transform: translateY(-50%);
    }
    p.muted {
      margin-top: var(--space-1);
    }
  `,
})
export class PasswordFieldComponent {
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly autocomplete = input('new-password');
  readonly control = input.required<FormControl<string | null>>();
  readonly busy = input(false);
  readonly error = input('');
  readonly visible = model(false);
}
