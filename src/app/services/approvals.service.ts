import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { DecisionInput, DecisionReceipt, ReviewQueue } from '../models/review';

const api = environment.baseUrl + '/dpms';
const decisions = api + '/decisions/';
const options = { timeout: 20000 };

@Injectable({ providedIn: 'root' })
export class ApprovalsService {
  private readonly http = inject(HttpClient);

  queue() {
    return this.http.get<ReviewQueue>(api + '/queue', options);
  }

  outstanding() {
    return this.http.get<DecisionReceipt[]>(decisions + 'outstanding', options);
  }

  submit(id: string, action: DecisionInput) {
    return this.http.post<DecisionReceipt>(decisions + id + '/register', action, options).pipe(
      map(validate(id, action, true)),
      switchMap((receipt) =>
        receipt.requestId === id && receipt.status === 'REGISTERED'
          ? this.execute(id, action)
          : of(receipt)
      )
    );
  }

  execute(id: string, action: DecisionInput) {
    return this.http
      .post<DecisionReceipt>(decisions + id + '/execute', null, options)
      .pipe(map(validate(id, action)));
  }

  check(id: string, action: DecisionInput) {
    return this.http
      .get<DecisionReceipt>(decisions + id, options)
      .pipe(map(validate(id, action, true)));
  }

  acknowledge(id: string) {
    return this.http.post<void>(decisions + id + '/acknowledge', null, options);
  }
}

// Only an exact echo of the frozen action can authorize execution or advance the queue.
function validate(id: string, expected: DecisionInput, allowOriginal = false) {
  return (receipt: DecisionReceipt) => {
    const actual = receipt?.action;
    if (
      !actual ||
      !receipt.requestId ||
      !['REGISTERED', 'APPLIED', 'REJECTED'].includes(receipt.status) ||
      actual.eventId !== expected.eventId ||
      actual.recipientId !== expected.recipientId ||
      !['APPROVE', 'DENY'].includes(actual.decision)
    )
      throw new Error('Unconfirmed decision');
    // A second tab may have won registration. Its action is for review only.
    if (allowOriginal && receipt.requestId !== id) return receipt;
    if (
      receipt.requestId !== id ||
      actual.eventRevision !== expected.eventRevision ||
      actual.accountRevision !== expected.accountRevision ||
      actual.agedOut !== expected.agedOut ||
      actual.decision !== expected.decision ||
      (actual.proposedPoints ?? undefined) !== expected.proposedPoints
    )
      throw new Error('Unconfirmed decision');
    return receipt;
  };
}
