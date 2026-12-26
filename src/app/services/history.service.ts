import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { PersonalBalance, PersonalHistory } from '../models/history';

const base = environment.baseUrl + '/dpms';

// Both reads are scoped to the verified account. A mail link is a position in
// the authorized result, never an ID to send to a privileged lookup endpoint.
@Injectable({ providedIn: 'root' })
export class HistoryService {
  private readonly http = inject(HttpClient);

  balance() {
    return this.http.get<PersonalBalance>(base + '/balance');
  }

  history() {
    return this.http.get<PersonalHistory>(base + '/history');
  }
}
