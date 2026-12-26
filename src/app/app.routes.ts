import { Route } from '@angular/router';
import { PREVIEW_ROUTES } from './preview.routes';

export const APP_ROUTES: Route[] = [
  ...PREVIEW_ROUTES,
  {
    path: 'users',
    loadChildren: () => import('./users/users.routes').then((m) => m.USERS_ROUTES),
  },
  {
    path: 'errors',
    loadChildren: () =>
      import('./error-pages/error-pages.routes').then((m) => m.ERROR_PAGES_ROUTES),
  },
  {
    path: '**',
    redirectTo: '/errors/404',
  },
];
