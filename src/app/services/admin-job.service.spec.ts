import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { AdminJobService } from './admin-job.service';

describe('AdminJobService', () => {
  it('revalidates saved reviews and retries only the specific failed attempt', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(AdminJobService);
    const http = TestBed.inject(HttpTestingController);
    const base = environment.baseUrl + '/admin-jobs';
    const input = { kind: 'EMAIL' as const, audience: 'ALL' as const };
    api.list().subscribe();
    http.expectOne({ url: base, method: 'GET' }).flush([]);
    api.register('key', input).subscribe();
    api.check('key').subscribe();
    api.cancel('key').subscribe();
    api.execute('key', 'SEND').subscribe();
    api
      .retry('key', { reference: 'ref', attempt: 2, recipientId: 3, status: 'FAILED' })
      .subscribe();
    api.acknowledge('key').subscribe();
    const bodies = {
      register: input,
      revalidate: null,
      cancel: null,
      execute: { confirmation: 'SEND' },
      retry: { reference: 'ref', attempt: 2 },
      acknowledge: null,
    };
    for (const [action, body] of Object.entries(bodies)) {
      const req = http.expectOne({ url: base + '/key/' + action, method: 'POST' });
      expect(req.request.body).toEqual(body);
      expect(req.request.timeout).toBe(20000);
      req.flush(null);
    }
    http.verify();
  });
});
