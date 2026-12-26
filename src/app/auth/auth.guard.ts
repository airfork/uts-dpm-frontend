import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateChildFn,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { map } from 'rxjs';
import { Roles } from './roles.types';
import { access } from '../ui/navbar/navigation';
import { AuthService } from '../services/auth.service';

export { landingFor } from './roles.types';

function check(route: ActivatedRouteSnapshot, state: RouterStateSnapshot) {
  const auth = inject(AuthService);
  const router = inject(Router);
  const path = router.parseUrl(state.url).root.children['primary']?.segments[0]?.path;
  const login = path === 'login';
  const password = path === 'passwordChange';
  // A forced change comes from a just-verified login or a 303. Conceal
  // the interrupted page now, without waiting for a second network request.
  if (password && auth.userData.changeRequired && auth.isAuthenticated()) return true;
  const roles: Roles[] =
    path === 'dpm' && route.queryParamMap.getAll('tab').includes('edit')
      ? access.catalog
      : (route.data['allowedRoles'] ?? []);
  return auth.refresh().pipe(
    map((user) => {
      if (!user || user.changeRequired) {
        if (!login && !password) auth.remember(state.url, roles);
        if (!user) return login || router.parseUrl('/login');
        return password || router.parseUrl('/passwordChange');
      }
      if (login || password) return router.parseUrl(auth.destination());
      if (!user.role || !roles.includes(user.role)) return router.parseUrl('/errors/403');
      auth.entered(state.url, roles);
      return true;
    })
  );
}

export const authGuard: CanActivateFn = check;
export const authChildGuard: CanActivateChildFn = check;
