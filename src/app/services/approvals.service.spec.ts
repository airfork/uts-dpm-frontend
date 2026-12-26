import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ApprovalsService } from './approvals.service';
import { DecisionInput } from '../models/review';
import { environment } from '../../environments/environment';

describe('ApprovalsService', () => {
  let service: ApprovalsService;
  let http: HttpTestingController;
  const path = environment.baseUrl + '/dpms/decisions/key';
  const action: DecisionInput = {
    eventId: 1,
    recipientId: 2,
    eventRevision: 4,
    accountRevision: 7,
    agedOut: false,
    decision: 'APPROVE',
    proposedPoints: 0,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ApprovalsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('executes only the immutable registration and never patches the event', () => {
    service.submit('key', action).subscribe((result) => expect(result.status).toBe('APPLIED'));
    const register = http.expectOne({ url: path + '/register', method: 'POST' });
    expect(register.request.body).toEqual(action);
    register.flush({ requestId: 'key', status: 'REGISTERED', action });
    const execute = http.expectOne({ url: path + '/execute', method: 'POST' });
    expect(execute.request.body).toBeNull();
    execute.flush({ requestId: 'key', status: 'APPLIED', action });
  });

  it('does not execute a terminal registration again', () => {
    service.submit('key', action).subscribe((result) => expect(result.status).toBe('REJECTED'));
    http.expectOne(path + '/register').flush({ requestId: 'key', status: 'REJECTED', action });
  });

  it('treats inconsistent status or target responses as uncertain', () => {
    for (const changed of [
      { requestId: 'different', action: { ...action, eventId: 5 } },
      { action: { ...action, proposedPoints: 1 } },
      { status: 'UNKNOWN' },
    ]) {
      const error = jasmine.createSpy();
      service.submit('key', action).subscribe({ error });
      http
        .expectOne(path + '/register')
        .flush({ requestId: 'key', status: 'REGISTERED', action, ...changed });
      expect(error).toHaveBeenCalled();
    }
  });
});
