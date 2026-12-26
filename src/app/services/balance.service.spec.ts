import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { BalanceService } from './balance.service';

describe('BalanceService', () => {
  it('pins the registered command and sends only its reference for later actions', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(BalanceService);
    const http = TestBed.inject(HttpTestingController);
    const base = environment.baseUrl + '/balances/';
    const input = {
      kind: 'REVERSE' as const,
      recipientId: 8,
      accountRevision: 0,
      eventId: 1,
      eventRevision: 2,
    };
    api.state(8).subscribe();
    api.register('key', input).subscribe();
    api.check('key').subscribe();
    api.execute('key').subscribe();
    api.cancel('key').subscribe();
    api.acknowledge('key').subscribe();
    for (const path of ['people/8', 'key']) {
      http.expectOne({ url: base + path, method: 'GET' }).flush({});
    }
    for (const action of ['register', 'execute', 'cancel', 'acknowledge']) {
      const req = http.expectOne({ url: base + 'key/' + action, method: 'POST' });
      expect(req.request.body).toEqual(action === 'register' ? input : null);
      expect(req.request.timeout).toBe(20000);
      req.flush(null);
    }
    http.verify();
  });
});
