import { computed, effect, untracked, Component, input, signal, inject } from '@angular/core';
import { AbstractControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { DpmService } from '../../services/dpm.service';
import { NotificationService } from '../../services/notification.service';
import { FormatService } from '../../services/format.service';
import PostDpmDto from '../../models/post-dpm-dto';
import UsernameDto from '../../models/username-dto';
import { first } from 'rxjs';
import { DPMGroup } from '../../models/dpm-type';
import { AuthService, DpmDraft } from '../../services/auth.service';
import { ApiError } from '../../services/error.service';
import { AutocompleteComponent } from '../../ui/autocomplete/autocomplete.component';
import { AutocompleteCompleteEvent } from '../../ui/autocomplete/autocomplete.types';
import { DatePickerComponent } from '../../ui/date-picker/date-picker.component';
import { ButtonComponent } from '../../ui/button/button.component';

type startEndTime = 'Start Time' | 'End Time';

@Component({
  selector: 'app-new-dpm',
  templateUrl: './new-dpm.component.html',
  imports: [ReactiveFormsModule, AutocompleteComponent, DatePickerComponent, ButtonComponent],
})
export class NewDpmComponent {
  private dpmService = inject(DpmService);
  private notificationService = inject(NotificationService);
  private formatService = inject(FormatService);

  homeFormGroup = input.required<FormGroup>();
  driverNames = input.required<UsernameDto[]>();
  private query = signal('');
  autocompleteResults = computed(() => {
    const query = this.query().toLowerCase();
    return this.driverNames()
      .filter((user) => user.name.toLowerCase().includes(query))
      .map((user) => user.name);
  });
  dpmGroups = input.required<DPMGroup[]>();
  isGroupsLoaded = input.required<boolean>();

  private auth = inject(AuthService);
  private attempt = signal<DpmDraft['attempt']>(this.auth.draft?.attempt);
  sending = () => this.attempt()?.() === 'sending';
  uncertain = () => this.attempt()?.() === 'uncertain';

  constructor() {
    // A response from a retired session can never prove this attempt failed.
    if (this.sending()) this.attempt()?.set('uncertain');
    effect(() => {
      const state = this.attempt()?.();
      if (state === 'succeeded') untracked(() => this.resetForm());
      if (state === 'rejected') {
        this.attempt.set(undefined);
        this.homeFormGroup().controls['name'].setValue('');
      }
    });
  }

  search(event: AutocompleteCompleteEvent) {
    this.query.set(event.query);
  }

  getInputBorderClass(control: AbstractControl | null): string {
    if (control == null) {
      return 'border-neutral-200 dark:border-neutral-600 focus:border-primary-500 focus:ring-primary-500/20';
    }

    if (this.hasErrors(control)) {
      return 'border-error-500 focus:border-error-500 focus:ring-error-500/20';
    }
    // Show success state if control is valid and has a value (covers pre-filled defaults like date)
    if ((control.dirty || control.touched || control.value) && control.valid) {
      return 'border-success-500 focus:border-success-500 focus:ring-success-500/20';
    }
    return 'border-neutral-200 dark:border-neutral-600 focus:border-primary-500 focus:ring-primary-500/20';
  }

  setStatusClass(control: AbstractControl | null, isInput = true): string {
    if (control == null) return 'text-base-content';
    const prefix = isInput ? 'border-' : 'text-';

    if (this.hasErrors(control)) return prefix + 'error-600';
    // Show success state if control is valid and has a value (covers pre-filled defaults)
    if ((control.dirty || control.touched || control.value) && control.valid)
      return prefix + 'success-600';
    return prefix === 'text-' ? 'text-base-content' : 'border-neutral-200 dark:border-neutral-700';
  }

  canSubmit() {
    return (
      !this.attempt() &&
      this.isGroupsLoaded() &&
      this.homeFormGroup().valid &&
      this.driverNames().filter((user) => user.name === this.name?.value).length === 1 &&
      this.dpmGroups().some((group) =>
        group.dpms.some(
          (type) => Number(type.id) === Number(this.homeFormGroup().get('type')?.value)
        )
      )
    );
  }

  onSubmit() {
    if (!this.canSubmit()) return;
    const account = this.auth.userData.accountId;
    const attempt: NonNullable<DpmDraft['attempt']> = signal('sending');
    this.attempt.set(attempt);
    this.auth.saveDraft(account, { ...this.homeFormGroup().getRawValue(), attempt });
    this.dpmService
      .create(this.formGroupToDto())
      .pipe(first())
      .subscribe({
        next: () => {
          // The user can leave while the request is in flight. Clear only this attempt.
          if (this.auth.draft?.attempt === attempt) this.auth.saveDraft(account);
          attempt.set('succeeded');
          this.notificationService.showSuccess('DPM Created', 'Success');
        },
        error: (error: unknown) => {
          const rejected = error instanceof ApiError && error.kind !== 'unconfirmed';
          if (rejected && this.auth.draft?.attempt === attempt)
            this.auth.saveDraft(account, { ...this.auth.draft, name: '', attempt: undefined });
          attempt.set(rejected ? 'rejected' : 'uncertain');
        },
      });
  }

  resetForm() {
    if (this.sending()) return;
    if (
      this.uncertain() &&
      !window.confirm(
        'Clear this form? The DPM may already exist. Check with a manager before recording it again.'
      )
    )
      return;
    this.attempt.set(undefined);
    const groups = this.dpmGroups();
    this.homeFormGroup().reset({
      dpmDate: new Date(),
      type: groups[0]?.dpms[0]?.id ?? null,
    });
    // Remove focus from button to clear focus ring
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  getStartTimeValidationMessages(): string {
    if (!this.hasErrors(this.startTime)) return '';

    return this.getTimeValidationMessages(
      'Start Time',
      this.startTime?.errors,
      this.startTime?.value?.toString()
    );
  }

  getEndTimeValidationMessages(): string {
    if (!this.hasErrors(this.endTime)) return '';

    return this.getTimeValidationMessages(
      'End Time',
      this.endTime?.errors,
      this.endTime?.value?.toString()
    );
  }

  getDpmDateValidationMessages(): string {
    if (!this.hasErrors(this.dpmDate)) return '';

    if (this.dpmDate?.errors?.['required']) {
      return 'Date is required';
    }

    return '';
  }

  getNameValidationMessages(): string {
    if (!this.hasErrors(this.name)) return '';

    if (this.name?.errors?.['required']) {
      return 'Name is required';
    }

    return '';
  }

  getBlockValidationMessages(): string {
    if (!this.hasErrors(this.block)) return '';

    if (this.block?.errors?.['required']) {
      return 'Block is required';
    }

    if (this.block?.errors?.['maxlength']) {
      return 'Block cannot be longer than 5 characters';
    }

    return '';
  }

  getLocationValidationMessages(): string {
    if (!this.hasErrors(this.location)) return '';

    if (this.location?.errors?.['required']) {
      return 'Location is required';
    }

    if (this.location?.errors?.['maxlength']) {
      return 'Location cannot be longer than 5 characters';
    }

    return '';
  }

  hasErrors(control: AbstractControl | null): boolean {
    if (!control) return false;
    return control.invalid && (control.dirty || control.touched);
  }

  get dpmDate() {
    return this.homeFormGroup().get('dpmDate');
  }

  get startTime() {
    return this.homeFormGroup().get('startTime');
  }

  get endTime() {
    return this.homeFormGroup().get('endTime');
  }

  get name() {
    return this.homeFormGroup().get('name');
  }

  get block() {
    return this.homeFormGroup().get('block');
  }

  get location() {
    return this.homeFormGroup().get('location');
  }

  get format() {
    return this.formatService;
  }

  formatPoints(points: number): string {
    let strPoints: string;
    if (points > 0) {
      strPoints = `+${points}`;
    } else {
      strPoints = points.toString();
    }

    const pointLabel = Math.abs(points) > 1 ? 'Points' : 'Point';
    return `(${strPoints} ${pointLabel})`;
  }

  private getTimeValidationMessages(
    title: startEndTime,
    errors: ValidationErrors | null | undefined,
    value: string | undefined
  ): string {
    if (errors?.['required']) {
      return `${title} is required`;
    }

    if (errors?.['minlength'] || errors?.['maxlength']) {
      return `${title} must be 4 digits`;
    }

    if (errors?.['pattern']) {
      if (value) {
        return `'${value}' is not a valid time`;
      }
      return 'Invalid time';
    }

    return 'Unknown validation error';
  }

  private formGroupToDto(): PostDpmDto {
    const values = this.homeFormGroup().value;
    const dto: PostDpmDto = {
      driver: values.name!,
      block: values.block!,
      date: this.formatService.dpmDate(values.dpmDate!),
      type: values.type!,
      location: values.location!,
      startTime: values.startTime!,
      endTime: values.endTime!,
    };

    if (values.notes) {
      dto.notes = values.notes;
    }

    return dto;
  }
}
