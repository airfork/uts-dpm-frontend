import {
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  forwardRef,
  inject,
  Injector,
  input,
  model,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  NgControl,
  Validator,
  ValidationErrors,
} from '@angular/forms';
import {
  displayDay,
  EASTERN_TODAY,
  monthView,
  parseDay,
  shiftDay,
  shiftMonth,
} from './service-day';

let nextId = 0;

@Component({
  selector: 'app-service-date',
  standalone: true,
  templateUrl: './service-date.component.html',
  styleUrl: './service-date.component.css',
  host: { '(keydown)': 'preventRepeat($event)' },
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ServiceDateComponent),
      multi: true,
    },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => ServiceDateComponent), multi: true },
  ],
})
export class ServiceDateComponent implements ControlValueAccessor, Validator, OnInit {
  readonly inputId = input('service-date-' + ++nextId);
  readonly label = input('Service date');
  // A range editor must distinguish an unfinished date from an open bound.
  readonly text = model('');
  readonly validationMessage = input('');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  readonly disabled = signal(false);
  readonly today = inject(EASTERN_TODAY);
  readonly active = signal('');
  readonly month = computed(() => (this.active() ? monthView(this.active()) : null));
  readonly selected = computed(() => parseDay(this.text()));
  readonly calendar = viewChild.required<ElementRef<HTMLDialogElement>>('calendar');
  private readonly injector = inject(Injector);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private control: NgControl | null = null;
  private onChange: (day: string | null) => void = () => {};
  private onTouched = () => {};

  ngOnInit() {
    // Resolve only after Angular has registered this accessor and its validator.
    this.control = this.injector.get(NgControl, null, { self: true });
  }

  writeValue(day: string | null) {
    this.text.set(displayDay(day ?? ''));
  }

  registerOnChange(fn: (day: string | null) => void) {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean) {
    this.disabled.set(disabled);
    if (disabled) this.calendar().nativeElement.close();
  }

  validate(): ValidationErrors | null {
    return this.text() && !this.selected() ? { serviceDate: true } : null;
  }

  get error(): string {
    if (this.validationMessage()) return this.validationMessage();
    if (!this.control?.touched || !this.control.invalid) return '';
    if (this.control.hasError('serviceDate')) return 'Enter a valid date in MM/DD/YYYY format.';
    return this.control.hasError('required') ? this.label() + ' is required.' : 'Check this date.';
  }

  edit(text: string) {
    this.text.set(text);
    this.onChange(this.selected());
  }

  get rawText() {
    return this.field().nativeElement.value;
  }

  focus() {
    this.field().nativeElement.focus();
  }

  blur() {
    const raw = this.rawText;
    if (raw !== this.text()) this.edit(raw);
    const day = this.selected();
    if (day) this.writeValue(day);
    this.onTouched();
  }

  preventRepeat(event: KeyboardEvent) {
    if (event.key === 'Enter' && event.repeat) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  open(event: Event) {
    event.preventDefault();
    if (this.disabled()) return;
    this.active.set(this.selected() ?? this.today());
    this.changeDetector.detectChanges();
    this.calendar().nativeElement.showModal();
    this.focusDate();
  }

  private focusDate() {
    this.calendar().nativeElement.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }

  moveMonth(amount: number) {
    this.active.update((day) => shiftMonth(day, amount));
  }

  navigate(event: KeyboardEvent) {
    const day = this.active();
    let next: string;
    switch (event.key) {
      case 'ArrowLeft':
        next = shiftDay(day, -1);
        break;
      case 'ArrowRight':
        next = shiftDay(day, 1);
        break;
      case 'ArrowUp':
        next = shiftDay(day, -7);
        break;
      case 'ArrowDown':
        next = shiftDay(day, 7);
        break;
      case 'PageUp':
        next = shiftMonth(day, event.shiftKey ? -12 : -1);
        break;
      case 'PageDown':
        next = shiftMonth(day, event.shiftKey ? 12 : 1);
        break;
      default:
        return;
    }
    event.preventDefault();
    this.active.set(next);
    this.changeDetector.detectChanges();
    this.focusDate();
  }

  choose(day: string) {
    this.writeValue(day);
    this.onChange(day);
    this.onTouched();
    this.calendar().nativeElement.close();
  }

  chooseYesterday() {
    this.choose(shiftDay(this.today(), -1));
  }
}
