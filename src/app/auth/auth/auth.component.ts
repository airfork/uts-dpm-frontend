import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeButtonComponent } from '../../ui/theme/theme-button.component';

@Component({
  selector: 'app-auth',
  host: { class: 'm3-workflow' },
  templateUrl: './auth.component.html',
  imports: [RouterOutlet, ThemeButtonComponent],
  styles: `
    header {
      background: var(--navy);
      color: var(--on-navy);
      border-bottom: 3px solid var(--orange);
    }
    header > div {
      display: flex;
      justify-content: space-between;
      align-items: center;
      min-height: 3.5rem;
      max-width: 75rem;
      margin: auto;
      padding: 0 var(--space-4);
      font-size: var(--heading);
    }
    main {
      max-width: 26.375rem;
      margin: auto;
      padding: clamp(2rem, 7vh, 3.625rem) var(--space-4);
    }
  `,
})
export class AuthComponent {}
