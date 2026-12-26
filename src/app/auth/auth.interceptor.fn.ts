import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, NEVER, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const api = environment.baseUrl + '/';
  if (
    !req.url.startsWith(api) ||
    req.url === api + 'auth/login' ||
    req.url === api + 'auth/session'
  )
    return next(req);
  if (
    req.method === 'POST' &&
    ['request', 'check', 'save'].some(
      (action) => req.urlWithParams === api + 'auth/access/' + action
    )
  ) {
    return next(req.clone({ headers: req.headers.delete('Authorization') }));
  }
  const auth = inject(AuthService);
  if (
    !auth.isAuthenticated() ||
    (auth.userData.changeRequired && req.url !== api + 'auth/changePassword')
  ) {
    return throwError(() => new HttpErrorResponse({ status: 401 }));
  }
  const generation = auth.generation;
  const current = () => generation === auth.generation && auth.isAuthenticated();
  return next(req.clone({ setHeaders: { Authorization: 'Bearer ' + auth.userData.token } })).pipe(
    // Legacy subscribers use first(). An empty completion would surface as a
    // spurious error in the new session, so retire stale responses silently.
    switchMap((event) => (current() ? of(event) : NEVER)),
    catchError((error) => {
      if (!current()) return NEVER;
      if (error instanceof HttpErrorResponse) {
        if (error.status === 401 || error.status === 303 || error.status === 403)
          auth.interrupt(error.status);
      }
      return throwError(() => error);
    })
  );
};
