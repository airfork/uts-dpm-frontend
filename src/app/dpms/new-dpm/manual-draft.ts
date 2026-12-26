import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { forkJoin, Subscription } from 'rxjs';
import { ManualInput, Submission } from '../../models/manual';
import { DPMGroup } from '../../models/dpm-type';
import { AuthService, DpmDraft } from '../../services/auth.service';
import { DpmService } from '../../services/dpm.service';
import { UserService } from '../../services/user.service';
import { LookupOption } from '../../ui/autocomplete/identity-lookup.component';
import { EASTERN_TODAY } from '../../ui/service-date/service-day';

interface TypeOption extends LookupOption {
  id: number;
  detail: string;
  groupId: number;
  groupRevision: number;
  revision: number;
}

function catalog(groups: DPMGroup[]): TypeOption[] {
  const options: TypeOption[] = [];
  for (const group of groups) {
    const groupId = Number(group.id);
    if (!group.active || !Number.isSafeInteger(groupId) || groupId <= 0 || group.revision == null)
      continue;
    for (const type of group.dpms) {
      if (
        !type.active ||
        type.revision == null ||
        !Number.isInteger(type.points) ||
        Math.abs(type.points) > 50
      )
        continue;
      options.push({
        id: type.id,
        label: type.name,
        points: type.points,
        revision: type.revision,
        groupId,
        detail: group.groupName,
        groupRevision: group.revision,
      });
    }
  }
  return options;
}

// Match manual registration. Unicode mode treats a valid surrogate pair as one code point.
const manualText: ValidatorFn = ({ value }) =>
  value?.includes('\0') || /\p{Surrogate}/u.test(value ?? '')
    ? { unsupportedCharacter: 'Retype this field to remove an unsupported character.' }
    : null;
const shortField = [
  Validators.required,
  Validators.pattern(/\S/),
  Validators.maxLength(5),
  manualText,
];

@Injectable()
export class ManualDraft {
  private auth = inject(AuthService);
  private owner = this.auth.userData.accountId;
  private users = inject(UserService);
  private dpms = inject(DpmService);
  private destroyRef = inject(DestroyRef);
  private catalogRequest?: Subscription;
  private today = inject(EASTERN_TODAY);
  readonly drivers = signal<LookupOption[]>([]);
  readonly types = signal<TypeOption[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly notice = signal('');
  readonly undoDraft = signal<DpmDraft | undefined>(undefined);
  readonly form = new FormGroup({
    recipientId: new FormControl<number | null>(null, Validators.required),
    typeId: new FormControl<number | null>(null, Validators.required),
    date: new FormControl(this.today(), [Validators.required, manualText]),
    block: new FormControl('', shortField),
    location: new FormControl('', shortField),
    startTime: new FormControl('', [Validators.required, manualText]),
    endTime: new FormControl('', [Validators.required, manualText]),
    notes: new FormControl('', [Validators.maxLength(250), manualText]),
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.form.pristine || this.loading() || this.failed()) return;
      this.undoDraft.set(undefined);
      this.notice.set('');
      this.save();
    });
  }

  advanceDay() {
    if (this.form.pristine && this.form.controls.date.value !== this.today()) {
      this.form.controls.date.setValue(this.today(), { emitEvent: false });
    }
  }

  private save() {
    const value = this.form.getRawValue();
    const type = this.types().find((row) => row.id === value.typeId);
    this.auth.saveDraft(this.owner, {
      ...value,
      groupId: type?.groupId,
      groupRevision: type?.groupRevision,
      typeRevision: type?.revision,
      typeName: type?.label,
      driver: this.drivers().find((row) => row.id === value.recipientId)?.label,
    });
  }

  load(afterLoad?: () => void) {
    this.loading.set(true);
    this.failed.set(false);
    // Keep controls detached until both complete snapshots arrive. An empty
    // options list would otherwise invalidate a saved selection on mount.
    this.catalogRequest?.unsubscribe();
    this.catalogRequest = forkJoin({
      names: this.users.getUserNames(),
      groups: this.dpms.getDpmGroups(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ names, groups }) => {
          this.drivers.set(
            names.map((row) => ({ id: row.id, label: row.name, detail: row.distinguishingLabel }))
          );
          this.types.set(catalog(groups));
          const saved = this.auth.draft;
          if (saved) this.restore(saved);
          this.loading.set(false);
          afterLoad?.();
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  private restore(saved: DpmDraft) {
    const driver = this.drivers().find((row) => row.id === saved.recipientId);
    const type = this.types().find(
      (row) =>
        row.id === saved.typeId &&
        row.revision === saved.typeRevision &&
        row.groupId === saved.groupId &&
        row.groupRevision === saved.groupRevision
    );
    const issues = [];
    if (saved.recipientId && !driver) issues.push('The driver is unavailable. Choose a driver.');
    if (saved.typeId && !type)
      issues.push('The type changed or is unavailable. Choose a DPM type.');
    this.form.reset(
      {
        ...saved,
        recipientId: driver ? saved.recipientId : null,
        typeId: type?.id ?? null,
        date: saved.date === undefined ? this.today() : saved.date,
      },
      { emitEvent: false }
    );
    this.form.markAsDirty();
    this.notice.set(
      issues.join(' ') || 'Your unsent New DPM was restored. Review it before sending.'
    );
    this.save();
  }

  clear() {
    this.undoDraft.set(this.auth.draft);
    this.reset();
  }

  reset() {
    this.form.reset({ date: this.today() }, { emitEvent: false });
    this.auth.saveDraft(this.owner);
    this.notice.set('');
  }

  undo() {
    const previous = this.undoDraft();
    if (!previous) return;
    this.undoDraft.set(undefined);
    this.restoreFrom(previous);
  }

  restoreFrom(previous: DpmDraft, afterLoad?: () => void) {
    this.auth.saveDraft(this.owner, previous);
    this.load(afterLoad);
  }

  freeze(): Submission | undefined {
    const { recipientId, typeId, date, block, location, startTime, endTime, notes } =
      this.form.getRawValue();
    const driver = this.drivers().find((row) => row.id === recipientId);
    const type = this.types().find((row) => row.id === typeId);
    if (
      this.form.invalid ||
      !recipientId ||
      !driver ||
      !type ||
      !date ||
      !block ||
      !location ||
      !startTime ||
      !endTime
    )
      return;
    const input: ManualInput = {
      recipientId,
      typeId: type.id,
      groupId: type.groupId,
      groupRevision: type.groupRevision,
      typeRevision: type.revision,
      date,
      block: block.trim(),
      location: location.trim(),
      startTime,
      endTime,
      notes: notes ?? '',
    };
    return {
      requestId: crypto.randomUUID(),
      input,
      status: 'UNCONFIRMED',
      driver: driver.label,
      distinguishingLabel: driver.detail,
      typeName: type.label,
      groupName: type.detail,
      suggestion: type.points,
    };
  }
}
