import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet, TitleCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { ThemeButtonComponent } from '../theme/theme-button.component';
import { access } from './navigation';

const narrow = '(max-width: 56rem)';
const compact = '(max-width: 37rem)';
const destinations = [
  { path: '/dpm', label: 'New DPM', roles: access.entry },
  { path: '/autogen', label: 'AutoGen', roles: access.autogen },
  { path: '/approvals', label: 'Approvals', roles: access.review },
  { path: '/drivers', label: 'My Drivers', roles: access.drivers },
  { path: '/datagen', label: 'Exports', roles: access.exports },
  { path: '/', label: 'My DPMs', roles: ['DRIVER'] },
];

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.css',
  imports: [RouterLink, NgTemplateOutlet, TitleCasePipe, ThemeButtonComponent],
  host: {
    '(document:click)': 'closeOutside($event)',
    '(document:focusin)': 'closeOutside($event)',
    '(keydown.escape)': 'dismiss()',
  },
})
export class NavbarComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notification = inject(NotificationService);
  readonly trigger = signal<HTMLButtonElement | null>(null);
  readonly current = signal(this.activeDestination());
  readonly adminPage = computed(() =>
    ['Users', 'Point balances', 'DPM types'].includes(this.current())
  );
  readonly links = computed(() =>
    destinations.filter((link) => link.roles.includes(this.auth.userData.role))
  );
  private readonly layout = toSignal(inject(BreakpointObserver).observe([narrow, compact]), {
    requireSync: true,
  });
  readonly twoRows = computed(() => this.layout().breakpoints[narrow]);
  readonly menu = computed(() => this.layout().breakpoints[compact] && this.links().length > 1);

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        this.current.set(this.activeDestination());
        this.trigger.set(null);
      });
  }

  private activeDestination() {
    const url = this.router.parseUrl(this.router.url);
    const segments = url.root.children['primary']?.segments;
    const path = segments?.[0]?.path ?? '';
    if (path === 'users')
      return segments?.[1]?.path === 'point-balances' ? 'Point balances' : 'Users';
    if (path === 'dpm' && url.queryParamMap.get('tab') === 'edit') return 'DPM types';
    return destinations.find((link) => link.path === '/' + path)?.label ?? 'My DPMs';
  }

  toggle(button: HTMLButtonElement) {
    this.trigger.update((open) => (open === button ? null : button));
  }

  closeOutside(event: Event) {
    const button = this.trigger();
    if (button && !button.parentElement?.contains(event.target as Node)) this.trigger.set(null);
  }

  dismiss() {
    this.trigger()?.focus();
    this.trigger.set(null);
  }

  signOut() {
    if (!this.auth.logout()) return;
    this.router.navigate(['/login']).then(() => this.notification.showInfo('Signed out'));
  }
}
