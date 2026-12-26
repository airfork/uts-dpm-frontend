import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-forgot',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="stack">
      @if (sent()) {
        <div class="stack" role="status">
          <h1>Check your email</h1>
          <p>
            If that email belongs to an active account, you’ll receive a link to set up or reset
            your password. Check your spam folder, too.
          </p>
        </div>
        <button class="action outline" type="button" (click)="sent.set(false)">
          Try another email
        </button>
      } @else {
        <h1>Forgot your password?</h1>
        <p>Enter the email registered with UTS DPM to request a setup or reset link.</p>
        <form class="stack" (submit)="$event.preventDefault(); request()" novalidate>
          <div class="field">
            <label for="email">Email</label>
            <input
              class="control"
              type="email"
              id="email"
              spellcheck="false"
              autocomplete="email"
              autocapitalize="none"
              required
              [readOnly]="busy()"
              [formControl]="email"
              aria-describedby="email-error"
              [attr.aria-invalid]="email.touched && email.invalid"
            />
            <p class="error" id="email-error" aria-live="polite">
              {{ email.touched && email.invalid ? 'Enter a valid email address.' : '' }}
            </p>
          </div>
          @if (failed()) {
            <p class="notice" role="alert">We couldn’t confirm your request. Please try again.</p>
          }
          <button class="action primary" type="submit" [disabled]="busy()">
            {{ busy() ? 'Requesting link…' : 'Send link' }}
          </button>
        </form>
      }
      @if (auth.unsaved) {
        <p class="notice">
          Keep this tab open to preserve your unsaved work. Open the email link in another tab, then
          return here to sign in.
        </p>
      }
      <p class="muted">
        Lost access to that mailbox? Contact a UTS administrator to verify your identity.
      </p>
      <a class="action" routerLink="/login">{{
        auth.hasCredential ? 'Return to my account' : 'Back to sign in'
      }}</a>
    </div>
  `,
})
export class ForgotComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService);
  readonly busy = signal(false);
  readonly sent = signal(false);
  readonly failed = signal(false);
  readonly email = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });

  request() {
    if (this.busy() || this.sent()) return;
    this.failed.set(false);
    this.email.markAsTouched();
    if (this.email.invalid) {
      document.getElementById('email')?.focus();
      return;
    }
    this.busy.set(true);
    this.http
      .post<void>(environment.baseUrl + '/auth/access/request', { email: this.email.value })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.email.reset();
          this.sent.set(true);
        },
        error: () => {
          this.busy.set(false);
          this.failed.set(true);
        },
      });
  }
}
