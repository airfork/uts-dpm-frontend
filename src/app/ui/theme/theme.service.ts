import { OverlayContainer } from '@angular/cdk/overlay';
import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';

type Theme = 'dark' | 'light';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly overlay = inject(OverlayContainer).getContainerElement();
  private readonly system = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly selected = signal<Theme>('light');
  readonly current = this.selected.asReadonly();

  constructor() {
    this.overlay.classList.add('uts');
    let preference: string | null = null;
    try {
      preference = localStorage.getItem('theme');
    } catch {
      // An explicit choice can still be used for this tab.
    }
    if (preference === 'dark' || preference === 'light') {
      this.apply(preference);
      return;
    }
    this.followSystem();
    this.system.addEventListener('change', this.followSystem);
    inject(DestroyRef).onDestroy(() =>
      this.system.removeEventListener('change', this.followSystem)
    );
  }

  toggle() {
    this.system.removeEventListener('change', this.followSystem);
    const next = this.current() === 'light' ? 'dark' : 'light';
    this.apply(next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Storage is optional.
    }
  }

  private readonly followSystem = () => this.apply(this.system.matches ? 'dark' : 'light');

  private apply(theme: Theme) {
    this.selected.set(theme);
    // Existing controls still read the document attribute during migration.
    this.root.dataset['theme'] = this.overlay.dataset['theme'] = theme;
  }
}
