import { Component, DestroyRef, OnInit, signal, inject, computed, viewChild } from '@angular/core';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import GetUserDetailDto, { AccessTarget } from '../../models/get-user-detail-dto';
import { first, Subject, takeUntil, finalize, Subscription, NEVER } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { GenerateTitle } from '../../shared/title-helper';
import { Title } from '@angular/platform-browser';
import { NotificationService } from '../../services/notification.service';
import { UserService } from '../../services/user.service';
import { DetailTab } from '../shared/tab.types';
import {
  DETAIL_DELETE_MESSAGE,
  DETAIL_EMAIL_MESSAGE,
  DetailOutputKey,
} from '../shared/confirm-box-info';
import { AuthService } from '../../services/auth.service';
import { BalanceComponent } from '../balance/balance.component';
import { StaffHistoryComponent } from '../staff-history/staff-history.component';
import { isReviewer, UserFormComponent } from '../user-form/user-form.component';
import { ConfirmBoxComponent } from '../../ui/confirm-box/confirm-box.component';

@Component({
  selector: 'app-user-detail',
  templateUrl: './user-detail.component.html',
  styleUrls: ['./user-detail.component.css'],
  imports: [
    RouterLink,
    UserFormComponent,
    ConfirmBoxComponent,
    StaffHistoryComponent,
    BalanceComponent,
  ],
  host: {
    '(document:visibilitychange)': 'resume()',
    '(window:pagehide)': '$event.persisted && clearProfile()',
    '(window:pageshow)': '$event.persisted && restore()',
  },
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
  private userService = inject(UserService);
  private titleService = inject(Title);
  private notificationService = inject(NotificationService);
  private authService = inject(AuthService);

  private readonly owner = this.authService.userData.accountId;
  readonly authorized = computed(() => {
    const identity = this.authService.userData;
    return (
      identity.accountId === this.owner && identity.role === 'ADMIN' && !identity.changeRequired
    );
  });
  readonly userId = signal('');
  readonly personId = computed(() => Number(this.userId()));
  readonly user = signal<GetUserDetailDto | null>(null);
  readonly unavailable = signal(false);
  readonly reviewer = computed(() => isReviewer(this.user()?.role ?? ''));
  readonly canDelete = computed(() => !this.viewingSelf() && this.user()?.reportCount === 0);
  readonly activeTabName = signal<DetailTab>('info');
  readonly balanceContext = signal('');
  readonly historyVersion = signal(0);
  readonly reviewDraft = signal(false);
  readonly profileOutdated = signal(false);
  readonly tabs = [
    { key: 'info', label: 'Info' },
    { key: 'dpms', label: 'DPMs' },
    { key: 'detail-actions', label: 'Actions' },
  ] as const;

  confirmModalOpen = signal(false);
  modalMessage = signal('');
  outputKey = signal<DetailOutputKey>('email');

  readonly accessLabel = computed(() =>
    (this.accessTarget()?.kind ?? this.user()?.accessKind) === 'SETUP'
      ? 'Resend setup link'
      : 'Send reset link'
  );
  readonly loadingProfile = signal(false);
  readonly checkingScope = signal(false);
  readonly sendingAccess = signal(false);
  readonly accessBusy = computed(
    () => this.loadingProfile() || this.sendingAccess() || !!this.profileForm()?.waiting()
  );
  readonly accessStatus = signal('');
  readonly accessError = signal('');

  ngOnInit() {
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ id }) => {
      this.userId.set(id);
      this.restore();
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.showTab(params);
    });
  }

  resume() {
    if (document.hidden || !this.user()) return;
    if (!this.authorized()) return this.clearProfile();
    this.closeConfirmation();
    this.loadProfile('resume');
  }

  restore() {
    this.clearProfile();
    if (
      !this.authorized() ||
      !/^[1-9]\d*$/.test(this.userId()) ||
      !Number.isSafeInteger(this.personId())
    )
      return;
    this.unavailable.set(false);
    this.loadProfile('initial');
  }

  clearProfile() {
    this.accountChanged.next();
    this.closeConfirmation();
    this.user.set(null);
    this.unavailable.set(true);
    this.profileOutdated.set(false);
    this.reviewDraft.set(false);
    this.titleService.setTitle(GenerateTitle('User Details'));
    this.accessStatus.set('');
    this.accessError.set('');
  }

  profileSaved(id: string) {
    if (id !== this.userId()) return;
    this.closeConfirmation();
    this.accessStatus.set('');
    this.accessError.set('');
    this.loadProfile('edited');
  }

  balanceChanged() {
    this.historyVersion.update((version) => version + 1);
    this.checkProfile();
  }

  checkProfile() {
    this.closeConfirmation();
    this.profileOutdated.set(true);
    this.loadProfile('recheck');
  }

  private loadProfile(reason: 'initial' | 'edited' | 'review' | 'conflict' | 'resume' | 'recheck') {
    const id = this.userId();
    this.profileRequest?.unsubscribe();
    this.loadingProfile.set(true);
    this.checkingScope.set(reason === 'resume');
    this.profileRequest = this.userService
      .getUser(id)
      .pipe(
        first(),
        takeUntil(this.accountChanged),
        takeUntil(reason === 'review' ? this.cancelReview : NEVER),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.loadingProfile.set(false);
          this.checkingScope.set(false);
        })
      )
      .subscribe({
        next: (user) => {
          this.reviewDraft.set(this.profileOutdated());
          this.profileOutdated.set(false);
          this.user.set(user);
          if (reason === 'review') this.openAccessConfirmation(id, user);
          if (reason === 'conflict') {
            this.accessError.set(
              'The account changed. Review the updated details before requesting another link.'
            );
          }
        },
        error: (error: HttpErrorResponse) => {
          if (reason === 'initial' || reason === 'resume' || [401, 403, 404].includes(error.status))
            this.clearProfile();
          else this.closeConfirmation();
        },
      });
  }

  activateTab(tab: DetailTab) {
    if (tab === this.activeTabName()) return;
    this.closeConfirmation();
    this.saveTabInUrl(tab);
  }

  private showTab(params: ParamMap) {
    const value = params.get('tab');
    const tab =
      params.has('dpm') || value === 'dpms' ? 'dpms' : value === 'detail-actions' ? value : 'info';
    this.balanceContext.set(tab + ':' + JSON.stringify(params.getAll('dpm')));
    if (this.activeTabName() !== tab) {
      this.closeConfirmation();
      this.activeTabName.set(tab);
    }
  }

  moveTab(event: KeyboardEvent, index: number) {
    const count = this.tabs.length;
    const next = {
      ArrowLeft: (index + count - 1) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const parent = (event.currentTarget as HTMLElement).parentElement;
    parent?.querySelectorAll('button')[next].focus();
    this.activateTab(this.tabs[next].key);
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
    if (!this.canDelete()) return;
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

  private saveTabInUrl(tab: DetailTab) {
    void this.router.navigate(['/users', this.userId()], {
      queryParams: { tab },
      replaceUrl: true,
    });
  }

  private deleteUser() {
    if (!this.canDelete()) return;
    this.userService
      .deleteUser(this.userId())
      .pipe(first(), takeUntil(this.accountChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () =>
          void this.router
            .navigate(['/users'])
            .then(() => this.notificationService.showSuccess('User has been deleted')),
        error: (error: HttpErrorResponse) => {
          if ([401, 403, 404].includes(error.status)) this.clearProfile();
          else if (error.status === 409) this.loadProfile('edited');
        },
      });
  }

  private sendPointsBalanceEmail() {
    this.userService
      .sendPointsBalance(this.userId())
      .pipe(first(), takeUntil(this.accountChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.notificationService.showSuccess('Email sent'),
        error: (error: HttpErrorResponse) => {
          if ([401, 403, 404].includes(error.status)) this.clearProfile();
        },
      });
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
          if ([401, 403, 404].includes(error.status)) this.clearProfile();
          else if (error.status === 409) {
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
