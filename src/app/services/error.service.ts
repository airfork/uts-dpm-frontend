import { Injectable, inject } from '@angular/core';
import { NotificationService } from './notification.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';

function classify(status: number) {
  if (status === 303) return 'password';
  if (status === 401) return 'expired';
  if (status === 403) return 'forbidden';
  if (status === 409 || status === 412) return 'stale';
  if (status < 300 || status === 408 || status >= 500) return 'unconfirmed';
  return 'rejected';
}

export class ApiError extends Error {
  readonly status = this.response.status;
  readonly error: unknown = this.response.error;
  readonly kind = classify(this.status);
  constructor(
    readonly response: HttpErrorResponse,
    message: string
  ) {
    super(message);
  }
}

@Injectable({ providedIn: 'root' })
export class ErrorService {
  private notifications = inject(NotificationService);

  errorResponse(error: HttpErrorResponse, detailMessage: string): Observable<never> {
    const failure = new ApiError(
      error,
      error.status === 303 ? 'Request failed, password change required' : detailMessage
    );
    if (failure.kind === 'password') this.notifications.showWarning('Password change required');
    else {
      const messages = {
        expired: 'Please sign in again.',
        forbidden: 'You do not have permission for this action.',
        stale: 'The record changed. Review the current details.',
        unconfirmed: 'The outcome is unconfirmed. Check the current status before trying again.',
        rejected: 'The request was rejected. Check your input.',
      };
      this.notifications.showError(messages[failure.kind], 'Error');
    }
    return throwError(() => failure);
  }
}
