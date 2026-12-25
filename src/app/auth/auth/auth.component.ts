import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ThemeButtonComponent } from '../../ui/theme/theme-button.component';

@Component({
  styles: `
    app-theme-button {
      position: absolute;
      top: var(--space-2);
      right: var(--space-4);
    }
  `,
  selector: 'app-auth',
  templateUrl: './auth.component.html',
  imports: [RouterOutlet, ThemeButtonComponent],
})
export class AuthComponent {}
