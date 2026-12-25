import { Component, DestroyRef, signal, inject } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { PasswordFieldComponent } from '../password-field.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  imports: [PasswordFieldComponent, ReactiveFormsModule, RouterLink],
  styles: `
    .heading {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-3);
      border-bottom: 1px solid var(--line);
    }
    h1 {
      padding-bottom: var(--space-3);
    }
    .fleet {
      width: min(8rem, 42%);
    }
  `,
})
export class LoginComponent {
  readonly auth = inject(AuthService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);

  private destroyRef = inject(DestroyRef);
  readonly saved =
    (this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation())?.extras.info ===
    'password-saved';

  loginFormGroup = new FormGroup({
    username: new FormControl('', [Validators.required]),
    password: new FormControl('', [Validators.required]),
  });

  badCredentials = signal(false);
  loading = signal(false);
  showPassword = signal(false);

  onSubmit() {
    if (this.loading() || this.loginFormGroup.invalid) return;
    this.loading.set(true);
    const values = this.loginFormGroup.value;
    this.auth
      .login(values.username!, values.password!)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.loginFormGroup.reset();
          this.router.navigateByUrl(this.auth.destination());
        },
        error: (error: HttpErrorResponse) => {
          this.loading.set(false);
          if (error.status === 401) {
            this.badCredentials.set(true);
            document.getElementById('password')?.focus();
          } else {
            this.notificationService.showError(
              'We couldn’t sign you in. Please try again.',
              'Error'
            );
          }
        },
      });
  }

  getUsernameValidationMessages(): string {
    if (!this.hasErrors(this.username)) return '';

    if (this.username?.errors?.['required']) {
      return 'Username is required';
    }

    return '';
  }

  getPasswordValidationMessages(): string {
    if (!this.hasErrors(this.password)) return '';

    if (this.password?.errors?.['required']) {
      return 'Password is required';
    }

    return '';
  }

  onUserInput() {
    if (this.badCredentials()) {
      this.badCredentials.set(false);
    }
  }

  hasErrors(control: AbstractControl | null): boolean {
    if (!control) return false;
    return control.invalid && (control.dirty || control.touched);
  }

  get username() {
    return this.loginFormGroup.get('username');
  }

  get password() {
    return this.loginFormGroup.get('password');
  }
}
