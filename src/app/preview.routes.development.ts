import { Route } from '@angular/router';

export const PREVIEW_ROUTES: Route[] = [
  {
    path: 'design-preview',
    loadComponent: () =>
      import('./design-preview/design-preview.component').then((m) => m.DesignPreviewComponent),
  },
  {
    path: 'redesign-gallery',
    loadComponent: () =>
      import('./design-preview/foundations.component').then((m) => m.FoundationsComponent),
  },
];
