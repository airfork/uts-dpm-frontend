import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { Person } from '../../models/roster';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { RosterService } from '../../services/roster.service';
import { UserService } from '../../services/user.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import { ConfirmBoxComponent } from '../../ui/confirm-box/confirm-box.component';
import { NoticeComponent } from '../../ui/notice/notice.component';
import { LIST_EMAIL_MESSAGE, LIST_RESET_MESSAGE, ListOutputKey } from '../shared/confirm-box-info';
import { ListTab } from '../shared/tab.types';
import { UserFormComponent } from '../user-form/user-form.component';

const emptyFilters = { search: '', assigned: false, managerId: 0, role: '' };

interface DirectoryState {
  admin: boolean;
  filters: typeof emptyFilters;
  desktopSize: number;
  offset: number;
  id: number | null;
  scroll: number;
}

@Component({
  selector: 'app-users-list',
  templateUrl: './users-list.component.html',
  styleUrl: './users-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SignedPointsPipe, NoticeComponent, UserFormComponent, ConfirmBoxComponent],
  host: {
    '(window:pageshow)': '$event.persisted && resume()',
    '(document:visibilitychange)': 'resume()',
  },
})
export class UsersListComponent {
  private readonly auth = inject(AuthService);
  private readonly api = inject(RosterService);
  private readonly users = inject(UserService);
  private readonly notifications = inject(NotificationService);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly owner = this.auth.userData.accountId;
  private readonly compact = toSignal(inject(BreakpointObserver).observe('(max-width: 42.5rem)'), {
    requireSync: true,
  });
  private fetching?: Subscription;
  private readonly scopeChanged = signal(false);
  protected readonly admin = this.auth.userData.role === 'ADMIN';
  protected readonly tab = signal<ListTab>('search');
  protected readonly creating = signal(false);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly missing = signal(false);
  protected readonly filters = signal(emptyFilters);
  protected readonly roles = this.users.orderRoles('Admin');
  protected readonly desktopSize = signal(10);
  protected readonly action = signal<ListOutputKey>('email');
  protected readonly confirming = signal(false);
  protected readonly busy = signal(false);
  protected readonly message = computed(() =>
    this.action() === 'email' ? LIST_EMAIL_MESSAGE : LIST_RESET_MESSAGE
  );

  protected readonly rows = signal<Person[]>([]);
  protected readonly managers = computed(() => this.rows().filter((row) => row.eligible));
  protected readonly reviewers = computed(() => {
    const assigned = new Set(this.rows().map((row) => row.managerId));
    return this.rows().filter((row) => row.eligible || assigned.has(row.id));
  });
  protected readonly labels = computed(
    () => new Map(this.reviewers().map((row) => [row.id, this.label(row)]))
  );
  protected readonly filtered = computed(() => {
    const { search, assigned, managerId, role } = this.filters();
    const query = search.trim().toLowerCase();
    return this.rows().filter(
      (row) =>
        (!assigned || row.assignedToMe) &&
        (!managerId || row.managerId === managerId) &&
        (!role || row.role === role) &&
        (this.label(row).toLowerCase().includes(query) ||
          (this.admin && row.email?.toLowerCase().includes(query)))
    );
  });

  // Keep the same person in view when size changes or the server reorders a page.
  private readonly anchor = signal<number | null>(null);
  private readonly offset = signal(0);
  protected readonly size = computed(() => (this.compact().matches ? 10 : this.desktopSize()));
  protected readonly start = computed(() => {
    const rows = this.filtered();
    const index = rows.findIndex((row) => row.id === this.anchor());
    const position = index < 0 ? Math.min(this.offset(), rows.length - 1) : index;
    return Math.floor(Math.max(0, position) / this.size()) * this.size();
  });
  protected readonly visible = computed(() =>
    this.filtered().slice(this.start(), this.start() + this.size())
  );

  constructor() {
    const route = inject(ActivatedRoute);
    const router = inject(Router);
    route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (params.has('search')) {
        void router.navigate([], {
          relativeTo: route,
          queryParams: { search: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    });
    const saved = this.auth.taskState<DirectoryState>('directory');
    if (saved && saved.admin === this.admin) {
      this.filters.set(saved.filters);
      this.desktopSize.set(saved.desktopSize);
      this.offset.set(saved.offset);
      this.anchor.set(saved.id);
    }
    this.refresh(saved?.admin === this.admin ? saved.scroll : undefined);
  }

  protected authorized() {
    const user = this.auth.userData;
    return (
      !this.scopeChanged() &&
      user.accountId === this.owner &&
      !user.changeRequired &&
      user.role === (this.admin ? 'ADMIN' : 'MANAGER')
    );
  }

  protected label(row: Person) {
    return row.distinguishingLabel ? row.name + ' · ' + row.distinguishingLabel : row.name;
  }

  protected activate(tab: ListTab) {
    if (tab === this.tab()) return;
    this.tab.set(tab);
    if (tab === 'create') this.creating.set(true);
    if (tab !== 'actions') this.refresh();
  }

  protected resume() {
    if (document.hidden) return;
    const focused = this.host.nativeElement.querySelector('[data-person-id]:focus');
    this.refresh(focused ? window.scrollY : undefined);
  }

  // A role change can still produce a successful response from this shared endpoint.
  private matchesRole(rows: Person[]) {
    if (!Array.isArray(rows)) return false;
    if (this.admin) {
      return (
        rows.some((row) => row?.id === this.owner && row.role === 'Admin') &&
        rows.every((row) => Number.isSafeInteger(row?.revision))
      );
    }
    return rows.every(
      (row) =>
        row &&
        row.revision === undefined &&
        row.email === undefined &&
        row.eligible === undefined &&
        (row.id !== this.owner || row.role === 'Manager')
    );
  }

  protected refresh(scroll?: number) {
    this.fetching?.unsubscribe();
    this.confirming.set(false);
    // Keep an in-progress create choice valid until the new options arrive.
    if (!this.admin) this.rows.set([]);
    if (!this.authorized()) return;
    this.failed.set(false);
    this.loading.set(true);
    this.fetching = this.api
      .list()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (response) => {
          this.loading.set(false);
          if (!this.authorized()) return;
          const rows = response?.rows;
          if (!this.matchesRole(rows)) {
            this.scopeChanged.set(true);
            this.accessLost();
            this.auth.interrupt(403);
            return;
          }
          this.rows.set(this.admin ? rows : rows.filter((row) => row.assignedToMe));
          const id = this.anchor();
          if (id !== null && !this.filtered().some((row) => row.id === id)) {
            this.missing.set(true);
            this.anchor.set(null);
          }
          if (scroll !== undefined && id !== null) this.reveal(this.anchor(), scroll);
        },
        error: ({ status }) => {
          if ([401, 403, 303].includes(status)) return this.accessLost();
          this.rows.set([]);
          this.loading.set(false);
          this.failed.set(true);
        },
      });
  }

  protected accessLost() {
    this.fetching?.unsubscribe();
    this.rows.set([]);
    this.filters.set(emptyFilters);
    this.tab.set('search');
    this.creating.set(false);
    this.confirming.set(false);
    this.loading.set(false);
    this.failed.set(true);
    this.auth.rememberTask('directory', this.owner, null, false);
  }

  protected filter(update: Partial<typeof emptyFilters>) {
    this.filters.update((filters) => ({ ...filters, ...update }));
    this.anchor.set(null);
    this.offset.set(0);
    this.missing.set(false);
    this.remember();
    this.refresh();
  }

  protected clear() {
    this.filter(emptyFilters);
    this.reveal(null);
  }

  protected turn(delta: number) {
    const index = this.start() + delta * this.size();
    const row = this.filtered()[index];
    if (!row) return;
    this.offset.set(index);
    this.anchor.set(row.id);
    this.missing.set(false);
    this.remember();
    if (this.admin) this.reveal(row.id);
    else this.refresh(window.scrollY);
  }

  protected resize(size: number) {
    this.desktopSize.set(size);
    this.remember();
    if (!this.admin) this.refresh(window.scrollY);
  }

  protected remember(id: number | null = null) {
    const state: DirectoryState = {
      admin: this.admin,
      filters: this.filters(),
      desktopSize: this.desktopSize(),
      offset: this.start(),
      id,
      scroll: window.scrollY,
    };
    this.auth.rememberTask('directory', this.owner, state, false);
  }

  protected focusRow(id: number) {
    this.anchor.set(id);
    this.offset.set(this.start());
  }

  private reveal(id: number | null, scroll?: number) {
    afterNextRender(
      () => {
        const selector = id === null ? '#userSearch' : '[data-person-id="' + id + '"]';
        const target = this.host.nativeElement.querySelector<HTMLElement>(selector);
        if (!target) return;
        if (scroll !== undefined) window.scrollTo({ top: scroll, behavior: 'instant' });
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'nearest' });
      },
      { injector: this.injector }
    );
  }

  protected confirm(action: ListOutputKey) {
    this.action.set(action);
    this.confirming.set(true);
  }

  protected runAction() {
    if (!this.authorized() || !this.admin || !this.confirming() || this.busy()) return;
    const reset = this.action() === 'reset';
    this.busy.set(true);
    const request = reset ? this.users.resetPointBalances() : this.users.sendPointsBalanceAll();
    request
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false))
      )
      .subscribe({
        next: () => {
          if (this.authorized())
            this.notifications.showSuccess(
              reset ? 'Part-timer point balances have been reset' : 'Emails have been queued'
            );
        },
        error: ({ status }) => {
          if ([401, 403, 303].includes(status)) this.accessLost();
        },
      });
  }
}
