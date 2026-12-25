import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { ManualReceipt, sameInput, Submission } from '../models/manual';

function validate(row: ManualReceipt) {
  const input = row?.input;
  if (
    typeof row?.requestId !== 'string' ||
    !row.requestId ||
    typeof row.driver !== 'string' ||
    typeof row.groupName !== 'string' ||
    typeof row.typeName !== 'string' ||
    !input ||
    ![input.typeId, input.groupId, input.recipientId].every(
      (id) => Number.isSafeInteger(id) && id > 0
    ) ||
    ![input.typeRevision, input.groupRevision].every((v) => Number.isSafeInteger(v) && v >= 0) ||
    ![input.date, input.block, input.location, input.startTime, input.endTime, input.notes].every(
      (v) => typeof v === 'string'
    ) ||
    (row.status !== 'REJECTED' && !Number.isInteger(row.suggestion)) ||
    (row.status === 'APPLIED' && !Number.isSafeInteger(row.eventId)) ||
    !['REGISTERED', 'DUPLICATE', 'APPLIED', 'REJECTED'].includes(row.status)
  ) {
    throw new Error('Unrecognized submission receipt');
  }
  return row;
}

// Only registration and status lookup can redirect to a competing request.
function forRequest(id: string) {
  return map((row: ManualReceipt) => {
    const result = validate(row);
    if (result.requestId !== id) throw new Error('Mismatched submission receipt');
    return result;
  });
}

const base = environment.baseUrl + '/dpms/manual/';

@Injectable({ providedIn: 'root' })
export class ManualService {
  private http = inject(HttpClient);

  outstanding() {
    return this.http
      .get<ManualReceipt[]>(base + 'outstanding')
      .pipe(map((rows) => rows.map(validate)));
  }

  check(id: string) {
    return this.http.get<ManualReceipt>(base + id).pipe(map(validate));
  }

  submit({ requestId, input }: Submission): Observable<ManualReceipt> {
    return this.http.post<ManualReceipt>(base + requestId + '/register', input).pipe(
      map((row) => {
        const result = validate(row);
        if (result.requestId === requestId && !sameInput(input, result.input)) {
          throw new Error('Registration differs from the frozen DPM');
        }
        return result;
      }),
      // The service can return an earlier, competing submission. Only its owner
      // can choose to continue that particular request after seeing its details.
      switchMap((receipt) =>
        receipt.requestId === requestId && receipt.status === 'REGISTERED'
          ? this.execute(requestId, false)
          : of(receipt)
      )
    );
  }

  execute(id: string, override: boolean) {
    return this.http.post<ManualReceipt>(base + id + '/execute', { override }).pipe(forRequest(id));
  }

  cancel(id: string) {
    return this.http.post<ManualReceipt>(base + id + '/cancel', null).pipe(forRequest(id));
  }

  acknowledge(id: string) {
    return this.http.post<void>(base + id + '/acknowledge', null, { observe: 'response' }).pipe(
      map((response) => {
        if (response.status !== 204) throw new Error('Unconfirmed acknowledgement');
      })
    );
  }
}
