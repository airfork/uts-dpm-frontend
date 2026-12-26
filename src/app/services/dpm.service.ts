import { Injectable, inject } from '@angular/core';
import { catchError, Observable, retry } from 'rxjs';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';
import HomeDpmDto from '../models/home-dpm-dto';
import DpmDetailPage from '../models/dpm-detail-page';
import { ErrorService } from './error.service';
import { DPMGroup } from '../models/dpm-type';
import { Catalog, CatalogInput, CatalogCommand } from '../models/catalog';
import { GetDpmColors } from '../models/get-dpm-colors';

const BASE_URL = environment.baseUrl + '/dpms';

const CATALOG = BASE_URL + '/catalog';
const REQUESTS = CATALOG + '/requests';

@Injectable({
  providedIn: 'root',
})
export class DpmService {
  private http = inject(HttpClient);
  private errorService = inject(ErrorService);

  getCurrentDpms(): Observable<HomeDpmDto[]> {
    return this.http.get<HomeDpmDto[]>(BASE_URL + '/current').pipe(
      retry(2),
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          "Something went wrong trying to get the user's current dpms"
        );
      })
    );
  }

  getAllForUser(id: string, page: number, size: number): Observable<DpmDetailPage> {
    return this.http.get<DpmDetailPage>(`${BASE_URL}/user/${id}?page=${page}&size=${size}`).pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          "Something went wrong trying to get the user' dpms"
        );
      })
    );
  }

  getDpmGroups(): Observable<DPMGroup[]> {
    return this.http.get<DPMGroup[]>(`${BASE_URL}/list`).pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          'Something went wrong trying to get the list of DPM types'
        );
      })
    );
  }

  getDpmColors(): Observable<GetDpmColors[]> {
    return this.http.get<GetDpmColors[]>(`${BASE_URL}/colors`).pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          'Something went wrong trying to get the list of DPM colors'
        );
      })
    );
  }

  catalog() {
    return this.http.get<Catalog>(CATALOG);
  }
  catalogRequests() {
    return this.http.get<CatalogCommand[]>(REQUESTS);
  }
  registerCatalog(requestId: string, input: CatalogInput) {
    return this.http.post<CatalogCommand>(REQUESTS, { requestId, input });
  }
  checkCatalog(requestId: string) {
    return this.http.get<CatalogCommand>(REQUESTS + '/' + requestId);
  }
  resolveCatalog(requestId: string, action: 'execute' | 'cancel' | 'ack') {
    return this.http.post<CatalogCommand>(REQUESTS + '/' + requestId + '/' + action, null);
  }
}
