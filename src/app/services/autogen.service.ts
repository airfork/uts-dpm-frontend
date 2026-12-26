import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { environment } from '../../environments/environment';
import { Batch, BatchCommand, Submission } from '../models/autogen';

const url = environment.baseUrl + '/autogen';
const requests = url + '/requests';

// A stored JSON object can come back with different property order. Never
// continue a registration if its shift or selection data differ in any way.
function canonical(value: unknown) {
  return JSON.stringify(value, (_, part) =>
    part && typeof part === 'object' && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part
  );
}

function validate(row: BatchCommand, expected?: Submission) {
  if (
    !row?.requestId ||
    row.input?.batch?.state !== 'PREVIEW' ||
    !Array.isArray(row.input.choices) ||
    !['REGISTERED', 'APPLIED', 'REJECTED'].includes(row.status) ||
    (row.status === 'APPLIED' &&
      (row.result?.state !== 'COMPLETE' || row.result.day !== row.input.batch.day)) ||
    (expected &&
      (row.requestId !== expected.requestId || canonical(row.input) !== canonical(expected.input)))
  )
    throw new Error('Unrecognized AutoGen receipt');
  return row;
}

@Injectable({ providedIn: 'root' })
export class AutogenService {
  private http = inject(HttpClient);

  current() {
    return this.http.get<Batch>(url + '/preview').pipe(
      map((batch) => {
        if (
          !['PREVIEW', 'COMPLETE', 'LEGACY'].includes(batch?.state) ||
          !Array.isArray(batch.rows) ||
          !Array.isArray(batch.issues) ||
          !Array.isArray(batch.mappings) ||
          !batch.excluded
        )
          throw new Error('Invalid AutoGen data');
        return batch;
      })
    );
  }

  outstanding() {
    return this.http
      .get<BatchCommand[]>(requests)
      .pipe(map((rows) => rows.map((row) => validate(row))));
  }

  register({ requestId, input }: Submission) {
    return this.http
      .post<BatchCommand>(requests, { requestId, input })
      .pipe(map((row) => validate(row, { requestId, input })));
  }

  check(task: Submission) {
    return this.http
      .get<BatchCommand>(requests + '/' + task.requestId)
      .pipe(map((row) => validate(row, task)));
  }

  action(task: Submission, action: 'execute' | 'cancel' | 'ack') {
    return this.http
      .post<BatchCommand>(requests + '/' + task.requestId + '/' + action, null)
      .pipe(map((row) => validate(row, task)));
  }
}
