import { Component, OnInit, signal, inject } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { first } from 'rxjs';
import { Router } from '@angular/router';
import { NotificationService } from '../../services/notification.service';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { PasswordsEqualValidator } from '../directives/passwords-equal.directive';
import { PasswordsNotEqualValidator } from '../directives/passwords-not-equal.directive';
import ChangePasswordDto from '../../models/change-password-dto';
import { HttpErrorResponse } from '@angular/common/http';
import {
  PasswordFieldComponent,
  passwordLength,
  tooLongMessage,
} from '../password-field.component';

@Component({
  selector: 'app-change-password',
  templateUrl: './change-password.component.html',
  imports: [ReactiveFormsModule, PasswordFieldComponent],
})
export class ChangePasswordComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private notificationService = inject(NotificationService);

  isLoading = signal(true);
  waitingForResponse = signal(false);
  changePasswordFormGroup = new FormGroup(
    {
      currentPassword: new FormControl('', [Validators.required]),
      newPassword: new FormControl('', [Validators.required, passwordLength]),
      confirmPassword: new FormControl('', [Validators.required]),
    },
    { validators: [PasswordsEqualValidator, PasswordsNotEqualValidator] }
  );

  ngOnInit() {
    this.authService
      .changePasswordRequired()
      .pipe(first())
      .subscribe((required) => {
        this.isLoading.set(false);
        if (!required) {
          this.router.navigateByUrl(this.authService.destination()).then(() => {
            this.notificationService.showWarning('Your password doesn’t need to change.');
          });
        }
      });
  }

  leave() {
    if (!this.waitingForResponse() && this.authService.logout())
      void this.router.navigateByUrl('/login');
  }

  onSubmit() {
    if (this.waitingForResponse()) return;
    this.changePasswordFormGroup.markAllAsTouched();
    if (this.changePasswordFormGroup.invalid) {
      const field = this.getCurrentPasswordValidationMessages()
        ? 'currentPassword'
        : this.getNewPasswordValidationMessages()
          ? 'newPassword'
          : 'confirmPassword';
      document.getElementById(field)?.focus();
      return;
    }
    this.waitingForResponse.set(true);
    this.authService
      .changePassword(this.formGroupToDto())
      .pipe(first())
      .subscribe({
        next: () => {
          this.changePasswordFormGroup.reset();
          void this.router.navigateByUrl('/login', { replaceUrl: true, info: 'password-saved' });
        },
        error: (error: HttpErrorResponse) => {
          this.waitingForResponse.set(false);
          const values = this.changePasswordFormGroup.value;
          if (error.status === 401) return;
          if (error.status === 422 && error.error?.message === 'Current password is incorrect') {
            this.notificationService.showError('Current password is incorrect', 'Error');
            this.changePasswordFormGroup.reset({
              ...values,
              currentPassword: '',
            });
            document.getElementById('currentPassword')?.focus();
            this.newPassword?.markAsTouched();
            this.confirmPassword?.markAsTouched();
          } else if (error.status === 422) {
            this.notificationService.showError(
              'Check your new password and enter it again to confirm.',
              'Error'
            );
            document.getElementById('newPassword')?.focus();
          } else {
            this.notificationService.showError(
              'We couldn’t confirm the password change. Try signing in with your new password.',
              'Error'
            );
          }
        },
      });
  }

  formGroupToDto(): ChangePasswordDto {
    const values = this.changePasswordFormGroup.value;
    return {
      currentPassword: values.currentPassword!,
      newPassword: values.newPassword!,
      confirmPassword: values.confirmPassword!,
    };
  }

  hasErrors(control: AbstractControl | null): boolean {
    if (!control) return false;
    return control.invalid && (control.dirty || control.touched);
  }

  getCurrentPasswordValidationMessages(): string {
    if (!this.hasErrors(this.currentPassword)) return '';

    if (this.currentPassword?.errors?.['required']) {
      return 'Current password is required';
    }

    return '';
  }

  getNewPasswordValidationMessages(): string {
    if (this.hasErrors(this.newPassword) && this.newPassword?.errors?.['required']) {
      return 'New password is required';
    }

    if (this.newPassword?.hasError('blank')) return 'Use more than spaces for your password.';
    if (this.newPassword?.errors?.['minlength']) {
      return 'New password must be at least 8 characters long';
    }

    if (this.hasErrors(this.newPassword) && this.newPassword?.hasError('tooLong')) {
      return tooLongMessage;
    }

    if (this.changePasswordFormGroup?.errors?.['passwordsNotEqual']) {
      return 'Password cannot be the same as your current password';
    }

    return '';
  }

  getConfirmPasswordValidationMessages(): string {
    if (this.hasErrors(this.confirmPassword) && this.confirmPassword?.errors?.['required']) {
      return 'Confirm password is required';
    }

    if (this.changePasswordFormGroup?.errors?.['passwordsEqual']) {
      return 'Password does not match new password';
    }

    return '';
  }

  get currentPassword() {
    return this.changePasswordFormGroup.get('currentPassword');
  }

  get newPassword() {
    return this.changePasswordFormGroup.get('newPassword');
  }

  get confirmPassword() {
    return this.changePasswordFormGroup.get('confirmPassword');
  }
}
