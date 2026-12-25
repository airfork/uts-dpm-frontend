import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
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
  FormsModule,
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
import { NgClass } from '@angular/common';
import { ButtonComponent } from '../../ui/button/button.component';

const POINTS_VALIDATORS = [Validators.required, Validators.pattern(/-?\d+/)];

@Component({
  selector: 'app-user-form',
  templateUrl: './user-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, FormsModule, ReactiveFormsModule, ButtonComponent],
})
export class UserFormComponent implements OnInit, OnChanges {
  private readonly destroyRef = inject(DestroyRef);
  readonly profileSaved = output<string>();
  private userService = inject(UserService);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private changeDetector = inject(ChangeDetectorRef);

  @Input() @Required layout: 'create' | 'edit' = 'edit';
  @Input() managers: string[] | null | undefined = undefined;
  @Input() userInfo?: { user: GetUserDetailDto; id: string };
  user = signal<GetUserDetailDto | null>(null);
  userId = signal<string | null>(null);
  waiting = signal(false);
  readonly staleAddress = signal(false);
  roles = signal<string[]>([]);

  // Store original values for change detection
  private originalValues: Record<string, unknown> | null = null;

  userFormGroup = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
    firstname: new FormControl('', [Validators.required]),
    lastname: new FormControl('', [Validators.required]),
    points: new FormControl(0, POINTS_VALIDATORS),
    manager: new FormControl(''),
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
    if (changes['managers'] && this.layout === 'create') {
      this.managers = changes['managers'].currentValue;
      this.setCreateFormData();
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
    if (this.waiting()) return;
    if (this.layout == 'edit') {
      this.editUser();
    } else {
      this.createUser();
    }
  }

  isButtonDisabled(): boolean {
    if (this.layout === 'edit') {
      return this.staleAddress() || !this.userFormGroup.valid || !this.hasFormChanged();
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

  getInputBorderClass(control: AbstractControl | null, controlName?: string): string {
    if (control == null) {
      return 'border-neutral-200 dark:border-neutral-600 focus:border-primary-500 focus:ring-primary-500/20';
    }

    if (this.hasErrors(control)) {
      return 'border-error-500 focus:border-error-500 focus:ring-error-500/20';
    }
    // Show success state only if control is valid AND value has actually changed from original
    if (control.valid && controlName && this.hasFieldChanged(controlName)) {
      return 'border-success-500 focus:border-success-500 focus:ring-success-500/20';
    }
    return 'border-neutral-200 dark:border-neutral-600 focus:border-primary-500 focus:ring-primary-500/20';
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
      manager: this.managers![0],
      role: this.roles()[0],
      fullTime: user.fullTime,
    };

    this.userFormGroup.reset(initialValues);
    this.originalValues = { ...initialValues };
  }

  private setCreateFormData() {
    if (this.managers) {
      this.userFormGroup.reset({
        manager: this.managers[0],
        role: this.roles()[0],
        fullTime: false,
      });
    } else {
      this.userFormGroup.reset({
        role: this.roles()[0],
        fullTime: false,
      });
    }
    this.points?.removeValidators(POINTS_VALIDATORS);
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
      manager: values.manager!,
      role: values.role!,
      fullTime: values.fullTime!,
    };
  }

  private initCreateLayout() {
    this.roles.set(this.userService.orderRoles('Driver'));
    this.setCreateFormData();
    this.changeDetector.detectChanges();
  }

  private initEditLayout() {
    if (!this.userInfo) {
      console.error('User and id must be passed in if using the edit layout');
      return;
    }

    this.staleAddress.set(false);
    const user = this.userInfo.user;
    this.user.set(user);
    this.userId.set(this.userInfo.id);
    this.roles.set(this.userService.orderRoles(user.role));
    this.managers = this.userService.orderManagers(user.manager, user.managers);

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
          if (this.userId() === userId && error.status === 409) this.staleAddress.set(true);
        },
      });
  }

  private createUser() {
    this.waiting.set(true);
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
          this.userFormGroup.reset({
            manager: this.managers![0],
            role: this.roles()[0],
            fullTime: false,
          });
          this.changeDetector.detectChanges();
        },
        error: (error: HttpErrorResponse) => {
          if (error.status === 422) {
            this.notificationService.showError(
              'A user with this email/username already exists',
              'Error'
            );
            const values = this.userFormGroup.value;
            this.userFormGroup.reset({ ...values, email: '' });
            this.firstname?.markAsTouched();
            this.lastname?.markAsTouched();
            this.changeDetector.detectChanges();
          } else {
            this.notificationService.showError('Something went wrong, please try again', 'Error');
            console.error('Something went wrong trying to create the user', error);
          }
        },
      });
  }
}
