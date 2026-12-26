import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { Roster, StaffHistory, TransferInput, TransferReceipt } from '../models/roster';

const options = { timeout: 20000 };
const roster = environment.baseUrl + '/roster';
const transfers = roster + '/transfers/';

@Injectable({ providedIn: 'root' })
export class RosterService {
  private http = inject(HttpClient);

  list() {
    return this.http.get<Roster>(roster, options);
  }

  history(id: number) {
    return this.http.get<StaffHistory>(roster + '/' + id + '/history', options);
  }

  register(requestId: string, input: TransferInput) {
    return this.http.post<TransferReceipt>(transfers + requestId + '/register', input, options);
  }

  outstanding() {
    return this.http.get<TransferReceipt[]>(transfers + 'outstanding', options);
  }

  check(requestId: string) {
    return this.http.get<TransferReceipt>(transfers + requestId, options);
  }

  execute(requestId: string) {
    return this.http.post<TransferReceipt>(transfers + requestId + '/execute', null, options);
  }

  cancel(requestId: string) {
    return this.http.post<TransferReceipt>(transfers + requestId + '/cancel', null, options);
  }

  acknowledge(requestId: string) {
    return this.http.post<void>(transfers + requestId + '/acknowledge', null, options);
  }
}
