import { Component, DestroyRef, OnInit, signal, inject, computed, viewChild } from '@angular/core';
import { Location, NgClass, UpperCasePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import GetUserDetailDto, { AccessTarget } from '../../models/get-user-detail-dto';
import { first, catchError, of, Subject, takeUntil, finalize, Subscription, NEVER } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { GenerateTitle } from '../../shared/title-helper';
import { Title } from '@angular/platform-browser';
import { NotificationService } from '../../services/notification.service';
import DpmDetailDto from '../../models/dpm-detail-dto';
import { DpmService } from '../../services/dpm.service';
import { UserService } from '../../services/user.service';
import { DetailTab } from '../shared/tab.types';
import {
  DETAIL_DELETE_MESSAGE,
  DETAIL_EMAIL_MESSAGE,
  DetailOutputKey,
} from '../shared/confirm-box-info';
import { AuthService } from '../../services/auth.service';
import { DataTableComponent } from '../../ui/data-table/data-table.component';
import { TableColumn, LazyLoadEvent } from '../../ui/data-table/data-table.types';
import { FormsModule } from '@angular/forms';
import { UserFormComponent } from '../user-form/user-form.component';
import { ConfirmBoxComponent } from '../../ui/confirm-box/confirm-box.component';
import { BlockPipe } from '../../shared/pipes/BlockPipe';
import { PointsPipe } from '../../shared/pipes/PointsPipe';
import { PageHeaderComponent } from '../../ui/page-header/page-header.component';
import { EmptyStateComponent } from '../../ui/empty-state/empty-state.component';
import { SkeletonComponent } from '../../ui/skeleton';

@Component({
  selector: 'app-user-detail',
  templateUrl: './user-detail.component.html',
  styleUrls: ['./user-detail.component.css'],
  imports: [
    FormsModule,
    NgClass,
    UpperCasePipe,
    UserFormComponent,
    ConfirmBoxComponent,
    BlockPipe,
    PointsPipe,
    DataTableComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    SkeletonComponent,
  ],
})
export class UserDetailComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly accountChanged = new Subject<void>();
  private readonly cancelReview = new Subject<void>();
  private readonly profileForm = viewChild(UserFormComponent);
  private readonly accessTarget = signal<AccessTarget | undefined>(undefined);
  private profileRequest?: Subscription;
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private location = inject(Location);
  private userService = inject(UserService);
  private titleService = inject(Title);
  private notificationService = inject(NotificationService);
  private dpmService = inject(DpmService);
  private authService = inject(AuthService);

  private lastLazyLoadEvent?: LazyLoadEvent;
  private readonly PAGE_SIZE = 10;

  userId = signal('');
  isInitialLoad = signal(true);

  columns: TableColumn<DpmDetailDto>[] = [
    { field: 'type', header: 'Type', headerClass: 'w-[50%]' },
    { field: 'date', header: 'Date', headerClass: 'w-[25%]' },
    { field: 'status', header: 'Status', headerClass: 'w-[25%]' },
  ];
  loadingDpms = signal(false);
  totalRecords = signal(0);
  activeTabName = signal<string>('info');
  activeTabIndex = signal(0);

  // Pagination computed signals
  currentPage = computed(() => {
    if (!this.lastLazyLoadEvent) return 0;
    return Math.floor(this.lastLazyLoadEvent.first / this.lastLazyLoadEvent.rows);
  });
  totalPages = computed(() => Math.ceil(this.totalRecords() / this.PAGE_SIZE));

  user = signal<GetUserDetailDto | null>(null);
  dpms = signal<DpmDetailDto[]>([]);
  confirmModalOpen = signal(false);
  modalMessage = signal('');
  outputKey = signal<DetailOutputKey>('email');

  readonly accessLabel = computed(() =>
    (this.accessTarget()?.kind ?? this.user()?.accessKind) === 'SETUP'
      ? 'Resend setup link'
      : 'Send reset link'
  );
  readonly loadingProfile = signal(false);
  readonly sendingAccess = signal(false);
  readonly accessBusy = computed(
    () => this.loadingProfile() || this.sendingAccess() || !!this.profileForm()?.waiting()
  );
  readonly accessStatus = signal('');
  readonly accessError = signal('');

  // Expandable row state
  expandedDpmId = signal<number | null>(null);

  ngOnInit() {
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ id }) => {
      this.accountChanged.next();
      this.closeConfirmation();
      this.userId.set(id);
      this.user.set(null);
      this.dpms.set([]);
      this.totalRecords.set(0);
      this.loadingDpms.set(false);
      this.expandedDpmId.set(null);
      this.accessStatus.set('');
      this.accessError.set('');
      this.loadProfile('initial');
      this.showTab(this.route.snapshot.queryParamMap.get('tab'));
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.showTab(params.get('tab'));
    });
  }

  profileSaved(id: string) {
    if (id !== this.userId()) return;
    this.closeConfirmation();
    this.accessStatus.set('');
    this.accessError.set('');
    this.loadProfile('edited');
  }

  private loadProfile(reason: 'initial' | 'edited' | 'review' | 'conflict') {
    const id = this.userId();
    this.profileRequest?.unsubscribe();
    this.loadingProfile.set(true);
    this.profileRequest = this.userService
      .getUser(id)
      .pipe(
        first(),
        takeUntil(this.accountChanged),
        takeUntil(reason === 'review' ? this.cancelReview : NEVER),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loadingProfile.set(false))
      )
      .subscribe({
        next: (user) => {
          this.user.set(user);
          this.setTitle();
          if (reason === 'review') this.openAccessConfirmation(id, user);
          if (reason === 'conflict') {
            this.accessError.set(
              'The account changed. Review the updated details before requesting another link.'
            );
          }
        },
        // The service already reports profile read errors.
        error: () => this.closeConfirmation(),
      });
  }

  toggleExpand(dpm: DpmDetailDto) {
    if (this.expandedDpmId() === dpm.id) {
      this.expandedDpmId.set(null);
    } else {
      this.expandedDpmId.set(dpm.id);
    }
  }

  isExpanded(dpm: DpmDetailDto): boolean {
    return this.expandedDpmId() === dpm.id;
  }

  getStatusLabel(dpm: DpmDetailDto): string {
    // Check for "invisible" in status (e.g., "Approved; invisible to driver")
    if (dpm.status.toLowerCase().includes('invisible')) {
      return 'Hidden';
    }
    return dpm.status;
  }

  getStatusClasses(dpm: DpmDetailDto): string {
    // Check for "invisible" status first (e.g., "Approved; invisible to driver")
    if (dpm.status.toLowerCase().includes('invisible')) {
      return 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400';
    }
    switch (dpm.status) {
      case 'Approved':
        return 'bg-success-100 text-success-700 dark:bg-success-900/30 dark:text-success-400';
      case 'Pending':
        return 'bg-warning-100 text-warning-700 dark:bg-warning-900/30 dark:text-warning-400';
      case 'Denied':
        return 'bg-error-100 text-error-700 dark:bg-error-900/30 dark:text-error-400';
      case 'Not looked at':
        return 'bg-info-100 text-info-700 dark:bg-info-900/30 dark:text-info-400';
      default:
        return 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400';
    }
  }

  reviewDpm(dpm: DpmDetailDto, event: Event) {
    event.stopPropagation();
    if (dpm.ignored || dpm.status !== 'Not looked at') return;
    void this.router.navigate(['/approvals'], { queryParams: { dpm: dpm.id } });
  }

  activateTab(tab: DetailTab) {
    this.showTab(tab);
    this.saveTabInUrl(tab);
  }

  private showTab(value: string | null) {
    const tab = value === 'detail-actions' || value === 'dpms' ? value : 'info';
    if (this.activeTabName() !== tab) {
      this.closeConfirmation();
      this.activeTabName.set(tab);
    }

    const tabs = ['info', 'dpms', 'detail-actions'];
    const tabIndex = tabs.indexOf(tab);
    if (tabIndex !== -1) {
      this.onTabChange(tabIndex);
    }
  }

  onTabChange(index: number): void {
    this.activeTabIndex.set(index);

    if (index === 1 && this.dpms().length === 0 && !this.loadingDpms()) {
      this.lazyLoadEvent({ first: 0, rows: 10 });
    }
  }

  lazyLoadEvent(event: LazyLoadEvent) {
    this.lastLazyLoadEvent = event;
    this.loadingDpms.set(true);
    const size = event.rows;
    const page = event.first / size;

    this.dpmService
      .getAllForUser(this.userId(), page, size)
      .pipe(
        first(),
        takeUntil(this.accountChanged),
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.loadingDpms.set(false);
          this.notificationService.showError('Failed to load DPMs');
          return of({ content: [], totalElements: 0 });
        })
      )
      .subscribe((pageData) => {
        this.dpms.set(pageData.content);
        this.totalRecords.set(pageData.totalElements);
        this.loadingDpms.set(false);
        // Disable initial load animation after first data load
        setTimeout(() => this.isInitialLoad.set(false), 500);
      });
  }

  // Mobile pagination methods
  goToNextPage() {
    if (this.currentPage() < this.totalPages() - 1) {
      this.isInitialLoad.set(true);
      this.lazyLoadEvent({
        first: (this.currentPage() + 1) * this.PAGE_SIZE,
        rows: this.PAGE_SIZE,
      });
    }
  }

  goToPrevPage() {
    if (this.currentPage() > 0) {
      this.isInitialLoad.set(true);
      this.lazyLoadEvent({
        first: (this.currentPage() - 1) * this.PAGE_SIZE,
        rows: this.PAGE_SIZE,
      });
    }
  }

  handleConfirmEvent($event: string) {
    if (!this.confirmModalOpen() || this.outputKey() !== $event) return;
    switch ($event as DetailOutputKey) {
      case 'delete':
        this.deleteUser();
        break;
      case 'email':
        this.sendPointsBalanceEmail();
        break;
      case 'access':
        this.queueAccessEmail();
        break;
      default:
        console.warn('Unknown user detail output key: ' + $event);
    }
  }

  deleteUserClick() {
    this.cancelReview.next();
    // shouldn't happen, but just in case
    if (this.viewingSelf()) {
      this.notificationService.showWarning("You can't delete yourself -_-");
      return;
    }
    this.modalMessage.set(DETAIL_DELETE_MESSAGE);
    this.outputKey.set('delete');
    this.confirmModalOpen.set(true);
  }

  sendEmailClick() {
    this.cancelReview.next();
    this.modalMessage.set(DETAIL_EMAIL_MESSAGE);
    this.outputKey.set('email');
    this.confirmModalOpen.set(true);
  }

  closeConfirmation() {
    this.cancelReview.next();
    this.confirmModalOpen.set(false);
    this.accessTarget.set(undefined);
    this.modalMessage.set('');
  }

  reviewAccess() {
    if (this.accessBusy() || this.confirmModalOpen() || this.activeTabName() !== 'detail-actions')
      return;
    this.accessStatus.set('');
    this.accessError.set('');
    this.loadProfile('review');
  }

  private openAccessConfirmation(id: string, user: GetUserDetailDto) {
    if (this.activeTabName() !== 'detail-actions' || this.confirmModalOpen()) return;
    const { email, accessKind: kind } = user;
    if (!email?.trim() || (kind !== 'SETUP' && kind !== 'RESET')) {
      this.accessError.set(
        'Account access details are unavailable. Review the profile and try again.'
      );
      return;
    }
    this.accessTarget.set({ id, email, kind });
    const explanation =
      kind === 'SETUP'
        ? 'The optional setup link expires in seven days.'
        : 'The reset link expires in one hour. The current password works until a new one is saved.';
    this.modalMessage.set(`Email ${user.firstname} ${user.lastname} at ${email}? ${explanation}`);
    this.outputKey.set('access');
    this.confirmModalOpen.set(true);
  }

  viewingSelf(): boolean {
    return this.authService.userData.accountId === Number(this.userId());
  }

  goBack(): void {
    this.location.back();
  }

  private setTitle() {
    const user = this.user();
    if (!user) return;
    this.titleService.setTitle(
      `${GenerateTitle('User Details')} (${user.firstname} ${user.lastname})`
    );
  }

  private saveTabInUrl(tab: DetailTab) {
    // update query param to save tab state
    // need to set title in callback as it gets reset
    this.router
      .navigate(['.'], {
        relativeTo: this.route,
        queryParams: { tab },
        replaceUrl: true,
      })
      .then(() => this.setTitle());
  }

  private deleteUser() {
    this.userService
      .deleteUser(this.userId())
      .pipe(first())
      .subscribe(() => {
        this.router
          .navigate(['/users'])
          .then(() => this.notificationService.showSuccess('User has been deleted'));
      });
  }

  private sendPointsBalanceEmail() {
    this.userService
      .sendPointsBalance(this.userId())
      .pipe(first())
      .subscribe(() => this.notificationService.showSuccess('Email sent'));
  }

  private queueAccessEmail() {
    const target = this.accessTarget();
    if (!target || target.id !== this.userId() || this.accessBusy()) return;
    this.accessTarget.set(undefined);
    this.sendingAccess.set(true);
    this.userService
      .queueAccessEmail(target)
      .pipe(
        first(),
        takeUntil(this.accountChanged),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.sendingAccess.set(false))
      )
      .subscribe({
        next: () =>
          this.accessStatus.set(
            target.kind === 'SETUP' ? 'Setup email queued.' : 'Reset email queued.'
          ),
        error: (error: HttpErrorResponse) => {
          if (error.status === 409) {
            this.loadProfile('conflict');
          } else if (error.status === 429) {
            this.accessError.set('Too many requests. Try again later.');
          } else {
            this.accessError.set(
              'We could not confirm whether the email was queued. Check before trying again.'
            );
          }
        },
      });
  }
}
