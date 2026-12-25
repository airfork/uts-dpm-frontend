import {
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  inject,
  forwardRef,
  Injector,
  OnInit,
  input,
  linkedSignal,
  OnChanges,
  signal,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  NgControl,
  ValidationErrors,
  Validator,
  Validators,
} from '@angular/forms';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';

type ChoiceId = string | number;

export interface LookupOption {
  id: ChoiceId;
  label: string;
  /** Only a distinguishing attribute authorized for the current viewer. */
  detail?: string;
  points?: number | null;
}

@Component({
  selector: 'app-identity-lookup',
  imports: [SignedPointsPipe],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => IdentityLookupComponent),
      multi: true,
    },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => IdentityLookupComponent), multi: true },
  ],
  templateUrl: './identity-lookup.component.html',
})
export class IdentityLookupComponent implements ControlValueAccessor, Validator, OnChanges, OnInit {
  readonly label = input.required<string>();
  readonly inputId = input.required<string>();
  readonly placeholder = input('');
  readonly searchIcon = input(false);
  // Complete authorized snapshot. Filtering is local so no prior query can arrive late.
  readonly options = input.required<readonly LookupOption[]>();
  readonly query = signal('');
  readonly open = signal(false);
  readonly disabled = signal(false);
  readonly selectedId = signal<ChoiceId | null>(null);
  readonly selection = computed(() => this.options().find((row) => row.id === this.selectedId()));
  readonly results = computed(() => {
    const term = this.query().trim().toLowerCase();
    return this.options().filter(
      (row) => row.label.toLowerCase().includes(term) || row.detail?.toLowerCase().includes(term)
    );
  });
  readonly active = linkedSignal<readonly LookupOption[], ChoiceId | null>({
    source: this.results,
    computation: (items, prev) => items.find((row) => row.id === prev?.value)?.id ?? null,
  });
  readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  readonly summary = viewChild.required<ElementRef<HTMLButtonElement>>('summary');
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  private control: NgControl | null = null;
  private revalidate = () => {};
  private onChange: (value: ChoiceId | null) => void = () => {};
  private onTouched = () => {};

  ngOnInit() {
    this.control = this.injector.get(NgControl, null, { self: true });
  }

  ngOnChanges() {
    if (this.selectedId() !== null && !this.selection()) this.clear();
    else this.revalidate();
  }

  registerOnValidatorChange(fn: () => void) {
    this.revalidate = fn;
  }

  validate(control: AbstractControl): ValidationErrors | null {
    if (control.value == null) return null;
    return this.options().some((row) => row.id === control.value)
      ? null
      : { unavailableChoice: true };
  }

  get required(): boolean {
    return !!this.control?.control?.hasValidator(Validators.required);
  }

  get invalid(): boolean {
    return !!this.control?.invalid && !!this.control?.touched;
  }

  writeValue(value: ChoiceId | null) {
    this.selectedId.set(value);
    this.query.set('');
    this.close();
  }

  registerOnChange(fn: (value: ChoiceId | null) => void) {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean) {
    this.disabled.set(disabled);
    if (disabled) this.close();
  }

  optionId(id: ChoiceId) {
    return this.inputId() + '-option-' + encodeURIComponent(id);
  }

  close() {
    this.open.set(false);
    this.active.set(null);
  }

  blur() {
    this.close();
    this.onTouched();
    this.query.set('');
  }

  private clear() {
    this.selectedId.set(null);
    this.onChange(null);
  }

  edit(text: string) {
    this.clear();
    this.query.set(text);
    this.active.set(null);
    this.open.set(true);
  }

  change() {
    this.edit('');
    this.changeDetector.detectChanges();
    this.field().nativeElement.focus();
  }

  commit(row: LookupOption) {
    if (this.disabled() || !this.open() || !this.results().includes(row)) return;
    this.writeValue(row.id);
    this.onChange(row.id);
    this.onTouched();
    this.changeDetector.detectChanges();
    this.summary().nativeElement.focus();
  }

  guardRepeat(event: KeyboardEvent) {
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  }

  navigate(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === 'Escape' && this.open()) {
      event.stopPropagation();
      event.preventDefault();
      this.close();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = this.results().find((item) => item.id === this.active());
      if (!event.repeat && row) this.commit(row);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      this.open.set(true);
      const rows = this.results();
      if (!rows.length) return;
      const index = rows.findIndex((item) => item.id === this.active());
      const next = event.key === 'ArrowDown' ? index + 1 : index < 1 ? rows.length - 1 : index - 1;
      const id = rows[next % rows.length].id;
      this.active.set(id);
      this.changeDetector.detectChanges();
      this.field()
        .nativeElement.ownerDocument.getElementById(this.optionId(id))
        ?.scrollIntoView({ block: 'nearest' });
    }
  }
}
