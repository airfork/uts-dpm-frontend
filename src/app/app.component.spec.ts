import { TestBed } from '@angular/core/testing';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ThemeService } from './ui/theme/theme.service';
import { AppComponent } from './app.component';
import { AuthComponent } from './auth/auth/auth.component';

describe('AppComponent', () => {
  const root = document.documentElement;
  let previous: string | null;
  beforeEach(() => {
    previous = root.getAttribute('data-theme');
    spyOn(localStorage, 'getItem').and.returnValue('dark');
    spyOn(localStorage, 'setItem');
  });

  afterEach(() => {
    if (previous) root.setAttribute('data-theme', previous);
    else root.removeAttribute('data-theme');
  });

  it('follows the system until an explicit choice, even without writable storage', () => {
    (localStorage.getItem as jasmine.Spy).and.returnValue(null);
    (localStorage.setItem as jasmine.Spy).and.throwError('unavailable');
    const system = Object.assign(new EventTarget(), { matches: true });
    spyOn(window, 'matchMedia').and.returnValue(system as MediaQueryList);
    const theme = TestBed.inject(ThemeService);
    expect(theme.current()).toBe('dark');
    system.matches = false;
    system.dispatchEvent(new Event('change'));
    expect(theme.current()).toBe('light');
    theme.toggle();
    system.dispatchEvent(new Event('change'));
    expect(theme.current()).toBe('dark');
  });

  it('keeps sign-in, app and transparent overlay roots in sync without exposing tokens globally', () => {
    const app = TestBed.createComponent(AppComponent);
    app.detectChanges();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const scopes = [app.nativeElement as HTMLElement, overlay];
    for (const scope of scopes) {
      expect(scope.matches('.uts[data-theme="dark"]')).toBeTrue();
      expect(getComputedStyle(scope).getPropertyValue('--paper').trim()).toBe('#172239');
    }
    expect(getComputedStyle(root).getPropertyValue('--paper')).toBe('');
    expect(getComputedStyle(overlay).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    const auth = TestBed.createComponent(AuthComponent);
    auth.detectChanges();
    auth.nativeElement.querySelector('[aria-label="Switch to light mode"]').click();
    app.detectChanges();
    for (const scope of scopes) expect(scope.dataset['theme']).toBe('light');
  });
});
