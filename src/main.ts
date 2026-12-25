import { enableProdMode } from '@angular/core';
import { environment } from './environments/environment';
import { AppConfig } from './app.config';
import { AppComponent } from './app/app.component';
import { bootstrapApplication } from '@angular/platform-browser';

import { captureAccessLink } from './app/auth/access-link';

captureAccessLink();
window.addEventListener('popstate', captureAccessLink, true);
window.addEventListener('hashchange', captureAccessLink, true);

if (environment.production) {
  enableProdMode();
}

bootstrapApplication(AppComponent, AppConfig).catch((err) => console.error(err));
