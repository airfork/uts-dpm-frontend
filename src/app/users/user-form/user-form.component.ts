import {
  ChangeDetectionStrategy,
  DestroyRef,
  output,
  Component,
  Input,
  OnChanges,
  OnInit,
  signal,
  SimpleChanges,
  inject,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import GetUserDetailDto from '../../models/get-user-detail-dto';
import UserDetailDto from '../../models/user-detail-dto';
import { UserService } from '../../services/user.service';
import { AuthService } from '../../services/auth.service';
import Required from '../../shared/required-decorator';
import { first, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NotificationService } from '../../services/notification.service';
import CreateUserDto from '../../models/create-user-dto';
import { HttpErrorResponse } from '@angular/common/http';
import { Person } from '../../models/roster';
import {
  IdentityLookupComponent,
  LookupOption,
} from '../../ui/autocomplete/identity-lookup.component';
import { ButtonComponent } from '../../ui/button/button.component';

export function isReviewer(role: string) {
  return role === 'Manager' || role === 'Admin';
}

function requiredName(control: AbstractControl<string | null>) {
  return control.value?.trim() ? null : { required: true };
}

const POINTS_VALIDATORS = [Validators.required, Validators.pattern(/-?\d+/)];

@Component({
  selector: 'app-user-form',
  templateUrl: './user-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './user-form.component.css',
  imports: [IdentityLookupComponent, ReactiveFormsModule, ButtonComponent],
})
export class UserFormComponent implements OnInit, OnChanges {
  private readonly destroyRef = inject(DestroyRef);
  readonly profileSaved = output<string>();
  private userService = inject(UserService);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  readonly accessLost = output<void>();
  readonly refreshManagers = output<void>();
  readonly managerRejected = signal(false);

  @Input() @Required layout: 'create' | 'edit' = 'edit';
  @Input() set managers(rows: readonly Person[]) {
    this.managerOptions = rows
      .filter((row) => row.eligible === true)
      .map(({ id, name, distinguishingLabel }) => ({
        id,
        label: name,
        detail: distinguishingLabel,
      }));
  }
  managerOptions: LookupOption[] = [];
  @Input() userInfo?: { user: GetUserDetailDto; id: string };
  user = signal<GetUserDetailDto | null>(null);
  userId = signal<string | null>(null);
  waiting = signal(false);
  readonly conflict = signal('');
  roles = signal<string[]>([]);

  // Store original values for change detection
  private originalValues: Record<string, unknown> | null = null;

  userFormGroup = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
    firstname: new FormControl('', requiredName),
    lastname: new FormControl('', requiredName),
    points: new FormControl(0, POINTS_VALIDATORS),
    managerId: new FormControl<number | null>(null, Validators.required),
    role: new FormControl(''),
    fullTime: new FormControl(false, { nonNullable: true }),
  });

  ngOnChanges(changes: SimpleChanges) {
    const info = changes['userInfo'];
    // An in-progress draft belongs to its original email and revision, even when
    // an access-link review refreshes the account in the parent component.
    if (info && !info.firstChange && this.layout === 'edit' && this.userInfo) {
      if (this.userId() !== this.userInfo.id || !this.hasFormChanged()) this.initEditLayout();
    }
  }

  ngOnInit() {
    if (this.layout === 'create') {
      this.initCreateLayout();
    } else {
      this.initEditLayout();
    }
  }

  onSubmit() {
    if (this.waiting() || this.isButtonDisabled()) return;
    if (this.layout == 'edit') {
      this.editUser();
    } else {
      this.createUser();
    }
  }

  isButtonDisabled(): boolean {
    if (this.layout === 'edit') {
      const role = this.userFormGroup.controls.role;
      return (
        !!this.conflict() ||
        !this.userFormGroup.valid ||
        !this.hasFormChanged() ||
        (role.enabled && !this.roles().includes(role.value ?? ''))
      );
    }

    return !this.userFormGroup.valid;
  }

  hasErrors(control: AbstractControl | null): boolean {
    if (!control) return false;
    return control.invalid && (control.dirty || control.touched);
  }

  hasFormChanged(): boolean {
    if (!this.originalValues) return false;
    return Object.keys(this.originalValues).some((key) => this.hasFieldChanged(key));
  }

  hasFieldChanged(controlName: string, baseline = this.originalValues): boolean {
    if (!baseline || this.layout !== 'edit') return false;
    const currentValue = this.userFormGroup.get(controlName)?.value;
    // The text input returns a string even when the original balance was numeric.
    if (controlName === 'points' && /^-?\d+$/.test(currentValue)) {
      return Number(baseline[controlName]) !== Number(currentValue);
    }
    return baseline[controlName] !== currentValue;
  }

  resetForm(): void {
    if (this.layout === 'edit' && this.originalValues) {
      this.userFormGroup.reset(this.originalValues);
      this.userFormGroup.markAsPristine();
      this.userFormGroup.markAsUntouched();
    }
  }

  getEmailValidationMessages(): string {
    if (!this.hasErrors(this.email)) return '';

    if (this.email?.errors?.['required']) {
      return 'Email is required';
    }

    if (this.email?.errors?.['email']) {
      return 'Input is not a valid email address';
    }

    return '';
  }

  getFirstnameValidationMessages(): string {
    if (!this.hasErrors(this.firstname)) return '';

    if (this.firstname?.errors?.['required']) {
      return 'First name is required';
    }

    return '';
  }

  getLastnameValidationMessages(): string {
    if (!this.hasErrors(this.lastname)) return '';

    if (this.lastname?.errors?.['required']) {
      return 'Last name is required';
    }

    return '';
  }

  getPointsValidationMessages(): string {
    if (!this.hasErrors(this.points)) return '';

    if (this.points?.errors?.['required']) {
      return 'Points is required';
    }

    if (this.points?.errors?.['pattern']) {
      return 'Points must be a valid number';
    }

    return '';
  }

  get email() {
    return this.userFormGroup.get('email');
  }

  get firstname() {
    return this.userFormGroup.get('firstname');
  }

  get lastname() {
    return this.userFormGroup.get('lastname');
  }

  get points() {
    return this.userFormGroup.get('points');
  }

  private setEditFormData() {
    const user = this.user();
    if (!user) return;

    const initialValues = {
      email: user.email,
      firstname: user.firstname,
      lastname: user.lastname,
      points: user.points,
      managerId: null,
      role: user.role,
      fullTime: user.fullTime,
    };

    this.userFormGroup.reset(initialValues);
    this.originalValues = { ...initialValues };
  }

  private changedProfileFields(baseline = this.originalValues): Partial<UserDetailDto> {
    // PATCH only edited fields. Another administrator may have changed the saved address.
    return Object.fromEntries(
      Object.entries(this.userFormGroup.value).filter(([name]) =>
        this.hasFieldChanged(name, baseline)
      )
    );
  }

  private formGroupToCreateUserDto(): CreateUserDto {
    const values = this.userFormGroup.value;
    return {
      email: values.email!,
      firstname: values.firstname!,
      lastname: values.lastname!,
      managerId: values.managerId!,
      role: values.role!,
      fullTime: values.fullTime!,
    };
  }

  private initCreateLayout() {
    this.roles.set(this.userService.orderRoles('Driver'));
    this.userFormGroup.controls.points.disable();
    this.userFormGroup.reset({ role: 'Driver' });
  }

  private initEditLayout() {
    if (!this.userInfo) {
      console.error('User and id must be passed in if using the edit layout');
      return;
    }

    this.conflict.set('');
    const user = this.userInfo.user;
    this.user.set(user);
    this.userId.set(this.userInfo.id);
    const roles = this.userService.orderRoles(user.role);
    this.roles.set(isReviewer(user.role) ? roles.filter(isReviewer) : roles);
    // Assignment changes always go through the transfer review.
    this.userFormGroup.controls.managerId.disable();

    if (this.authService.userData.accountId === Number(this.userInfo.id)) {
      this.userFormGroup.get('role')!.disable();
    } else {
      this.userFormGroup.get('role')!.enable();
    }

    this.setEditFormData();
  }

  private editUser() {
    const userId = this.userId();
    const user = this.user();
    if (!userId || !user || this.isButtonDisabled()) return;
    const submitted = this.userFormGroup.getRawValue();
    const patch = this.changedProfileFields();
    if (patch.email !== undefined) patch.addressRevision = user.addressRevision;
    if (patch.role !== undefined) patch.revision = user.revision;
    this.waiting.set(true);

    this.userService
      .updateUser(patch, userId)
      .pipe(first(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.waiting.set(false);
          if (this.userId() !== userId) return;
          this.notificationService.showSuccess('User updated');

          // Capture only later edits before applying server-side conversion effects.
          const editedDuringSave = this.changedProfileFields(submitted);
          if (!user.fullTime && submitted.fullTime) submitted.points = 0;
          this.originalValues = submitted;
          this.userFormGroup.reset(submitted);
          this.userFormGroup.patchValue(editedDuringSave);
          this.profileSaved.emit(userId);
        },
        error: (error: HttpErrorResponse) => {
          this.waiting.set(false);
          if (this.userId() !== userId) return;
          if ([401, 403, 404].includes(error.status)) this.accessLost.emit();
          else if (error.status === 409) {
            this.conflict.set(
              patch.role === undefined
                ? 'The saved email changed. Refresh the page and review the current address before trying again.'
                : 'The account changed. Refresh the page and review the current role and email before trying again.'
            );
          }
        },
      });
  }

  private createUser() {
    this.waiting.set(true);
    this.managerRejected.set(false);
    this.userService
      .createUser(this.formGroupToCreateUserDto())
      .pipe(
        first(),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.waiting.set(false))
      )
      .subscribe({
        next: () => {
          this.notificationService.showSuccess('User created');
          this.userFormGroup.reset({ role: 'Driver' });
          this.profileSaved.emit('');
        },
        error: (error: HttpErrorResponse) => {
          if ([401, 403].includes(error.status)) {
            this.accessLost.emit();
          } else if (error.status === 400) {
            // The selected reviewer may have lost eligibility since the last roster read.
            this.userFormGroup.controls.managerId.reset();
            this.managerRejected.set(true);
            this.refreshManagers.emit();
          } else if (error.status === 422) {
            this.notificationService.showError(
              'A user with this email/username already exists',
              'Error'
            );
            const values = this.userFormGroup.value;
            this.userFormGroup.reset({ ...values, email: '' });
            this.firstname?.markAsTouched();
            this.lastname?.markAsTouched();
          } else {
            this.notificationService.showError('Something went wrong, please try again', 'Error');
          }
        },
      });
  }
}
