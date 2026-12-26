import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';
import { accessLink, clearAccessLink } from './access-link';
import { PasswordsEqualValidator } from './directives/passwords-equal.directive';
import { PasswordFieldComponent, passwordLength, tooLongMessage } from './password-field.component';

type Kind = 'SETUP' | 'RESET';
const endpoint = environment.baseUrl + '/auth/access/';

@Component({
  selector: 'app-access',
  imports: [ReactiveFormsModule, RouterLink, PasswordFieldComponent],
  templateUrl: './access.component.html',
})
export class AccessComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  private token: string | null = null;
  private request?: Subscription;

  readonly state = signal<Kind | 'checking' | 'unavailable' | 'failed'>('checking');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly form = new FormGroup(
    {
      newPassword: new FormControl('', [Validators.required, passwordLength]),
      confirmPassword: new FormControl('', Validators.required),
    },
    { validators: PasswordsEqualValidator }
  );

  constructor() {
    accessLink.pipe(takeUntilDestroyed()).subscribe((token) => {
      this.request?.unsubscribe();
      this.token = token;
      this.form.reset();
      this.error.set('');
      this.saving.set(false);
      this.check();
    });
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      this.token = null;
      clearAccessLink();
    });
  }

  check() {
    if (!this.token) {
      this.state.set('unavailable');
      return;
    }
    this.state.set('checking');
    this.request = this.http
      .post<{ kind: Kind }>(endpoint + 'check', { token: this.token })
      .subscribe({
        next: (result) => {
          const kind = result?.kind;
          this.state.set(kind === 'RESET' || kind === 'SETUP' ? kind : 'failed');
        },
        error: (error: HttpErrorResponse) => {
          if (error.status === 410) clearAccessLink();
          else this.state.set('failed');
        },
      });
  }

  newError() {
    const field = this.form.controls.newPassword;
    if (!field.touched || field.valid) return '';
    if (field.hasError('blank')) return 'Use more than spaces for your password.';
    return field.hasError('tooLong') ? tooLongMessage : 'Use at least 8 characters.';
  }

  confirmError() {
    const field = this.form.controls.confirmPassword;
    if (!field.touched) return '';
    if (!field.value) return 'Confirm your new password.';
    return this.form.hasError('passwordsEqual') ? 'Passwords do not match.' : '';
  }

  save() {
    if (
      this.saving() ||
      !this.token ||
      this.auth.hasCredential ||
      (this.state() !== 'SETUP' && this.state() !== 'RESET')
    )
      return;
    this.error.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      document.getElementById(this.newError() ? 'newPassword' : 'confirmPassword')?.focus();
      return;
    }
    this.saving.set(true);
    this.request = this.http
      .post<void>(endpoint + 'save', {
        token: this.token,
        password: this.form.controls.newPassword.value,
      })
      .subscribe({
        next: () => {
          clearAccessLink();
          void this.router.navigateByUrl('/login', { replaceUrl: true, info: 'password-saved' });
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          if (error.status === 410) {
            clearAccessLink();
          } else if (error.status === 422) {
            this.error.set('Choose a different password that meets the requirements.');
            document.getElementById('newPassword')?.focus();
          } else {
            this.error.set(
              'We couldn’t confirm the change. Try signing in with the new password or request another link.'
            );
          }
        },
      });
  }
}
