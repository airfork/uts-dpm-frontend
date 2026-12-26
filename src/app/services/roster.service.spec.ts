import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { RosterService } from './roster.service';

describe('RosterService', () => {
  it('uses scoped reads and never resends a selection when resolving a receipt', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(RosterService);
    const http = TestBed.inject(HttpTestingController);
    const base = environment.baseUrl + '/roster';
    const input = {
      sourceId: 4,
      sourceRevision: 1,
      replacementId: null,
      replacementRevision: null,
      role: 'Driver',
      all: true,
      rows: [],
    };
    api.list().subscribe();
    api.history(8).subscribe();
    api.register('key', input).subscribe();
    api.outstanding().subscribe();
    api.check('key').subscribe();
    api.execute('key').subscribe();
    api.cancel('key').subscribe();
    api.acknowledge('key').subscribe();
    for (const path of ['', '/8/history', '/transfers/outstanding', '/transfers/key']) {
      http.expectOne({ url: base + path, method: 'GET' });
    }
    for (const action of ['register', 'execute', 'cancel', 'acknowledge']) {
      const req = http.expectOne({ url: base + '/transfers/key/' + action, method: 'POST' });
      expect(req.request.body).toEqual(action === 'register' ? input : null);
    }
    http.verify();
  });
});
