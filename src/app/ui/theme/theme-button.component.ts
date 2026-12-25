import { Component, inject } from '@angular/core';
import { ThemeService } from './theme.service';

@Component({
  selector: 'app-theme-button',
  template: `
    <button
      type="button"
      (click)="theme.toggle()"
      [attr.aria-label]="
        theme.current() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
      "
    >
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        @if (theme.current() === 'light') {
          <path d="M20.35 15.35A9 9 0 0 1 8.65 3.65 9 9 0 1 0 20.35 15.35Z" />
        } @else {
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5m11-11L19 5"
          />
        }
      </svg>
    </button>
  `,
  styles: `
    button {
      display: grid;
      place-items: center;
      width: var(--target);
      height: var(--target);
      cursor: pointer;
      border-radius: var(--radius-control);
    }
    button:hover {
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    button:focus-visible {
      outline: 3px solid currentColor;
      outline-offset: -3px;
    }
  `,
})
export class ThemeButtonComponent {
  readonly theme = inject(ThemeService);
}
