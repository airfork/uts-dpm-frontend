import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { BalanceInput, BalanceReceipt, BalanceState } from '../models/balance';

const options = { timeout: 20000 };
const base = environment.baseUrl + '/balances/';

@Injectable({ providedIn: 'root' })
export class BalanceService {
  private readonly http = inject(HttpClient);

  state(recipientId: number) {
    return this.http.get<BalanceState>(base + 'people/' + recipientId, options);
  }

  register(requestId: string, input: BalanceInput) {
    return this.http.post<BalanceReceipt>(base + requestId + '/register', input, options);
  }

  check(requestId: string) {
    return this.http.get<BalanceReceipt>(base + requestId, options);
  }

  execute(requestId: string) {
    return this.http.post<BalanceReceipt>(base + requestId + '/execute', null, options);
  }

  cancel(requestId: string) {
    return this.http.post<BalanceReceipt>(base + requestId + '/cancel', null, options);
  }

  acknowledge(requestId: string) {
    return this.http.post<void>(base + requestId + '/acknowledge', null, options);
  }
}
