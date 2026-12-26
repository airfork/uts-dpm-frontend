import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { AdminInput, AdminJob, AdminMessage } from '../models/admin-job';

const base = environment.baseUrl + '/admin-jobs';
const options = { timeout: 20000 };

@Injectable({ providedIn: 'root' })
export class AdminJobService {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<AdminJob[]>(base, options);
  }

  register(id: string, input: AdminInput) {
    return this.http.post<AdminJob>(base + '/' + id + '/register', input, options);
  }

  check(id: string) {
    return this.http.post<AdminJob>(base + '/' + id + '/revalidate', null, options);
  }

  execute(id: string, confirmation: string) {
    return this.http.post<AdminJob>(base + '/' + id + '/execute', { confirmation }, options);
  }

  cancel(id: string) {
    return this.http.post<AdminJob>(base + '/' + id + '/cancel', null, options);
  }

  retry(id: string, { reference, attempt }: AdminMessage) {
    return this.http.post<AdminJob>(base + '/' + id + '/retry', { reference, attempt }, options);
  }

  acknowledge(id: string) {
    return this.http.post<void>(base + '/' + id + '/acknowledge', null, options);
  }
}
