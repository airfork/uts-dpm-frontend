import {
  ChangeDetectorRef,
  Component,
  DOCUMENT,
  inject,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SignedPointsPipe } from '../shared/pipes/signed-points.pipe';
import { IdentityLookupComponent } from '../ui/autocomplete/identity-lookup.component';
import { ButtonComponent } from '../ui/button/button.component';
import { FormFieldComponent } from '../ui/form-field/form-field.component';
import { ServiceDateComponent } from '../ui/service-date/service-date.component';
import { EASTERN_TODAY } from '../ui/service-date/service-day';
import { DecisionExamplesComponent } from './decision-examples.component';
import { HistoryExamplesComponent } from './history-examples.component';

@Component({
  selector: 'app-foundations',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    SignedPointsPipe,
    IdentityLookupComponent,
    FormFieldComponent,
    ButtonComponent,
    ServiceDateComponent,
    DecisionExamplesComponent,
    HistoryExamplesComponent,
  ],
  encapsulation: ViewEncapsulation.None,
  styleUrls: ['../../../docs/design-system/system.css', './foundations.component.css'],
  templateUrl: './foundations.component.html',
})
export class FoundationsComponent {
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly dark = signal(inject(DOCUMENT).documentElement.getAttribute('data-theme') === 'dark');
  readonly amounts = [2, -1, 0, null];
  readonly drivers = [
    { id: 11, label: 'Alex Kim', detail: 'Driver 11' },
    { id: 12, label: 'Alex Kim', detail: 'Driver 12' },
    { id: 13, label: 'Avery Lindqvist' },
    { id: 14, label: 'Riley Patel' },
  ];
  readonly types = [
    { id: 1, label: 'Off route', detail: 'Service', points: -1 },
    { id: 2, label: 'Customer commendation', detail: 'Recognition', points: 2 },
    { id: 3, label: 'Picked up block', detail: 'Coverage', points: 1 },
    { id: 4, label: 'Picked up block', detail: 'Training', points: 0 },
  ];
  readonly form = new FormGroup({
    driver: new FormControl<number | null>(null, Validators.required),
    type: new FormControl<number | null>(null, Validators.required),
    date: new FormControl(inject(EASTERN_TODAY)(), Validators.required),
    block: new FormControl('', [
      Validators.required,
      Validators.pattern(/\S/),
      Validators.maxLength(5),
    ]),
    location: new FormControl('', [
      Validators.required,
      Validators.pattern(/\S/),
      Validators.maxLength(5),
    ]),
    start: new FormControl('', Validators.required),
    end: new FormControl('', Validators.required),
  });
  readonly points = new FormControl<number | null>(0, Validators.required);
  readonly checked = signal(false);

  checkFields(form: HTMLFormElement) {
    this.form.markAllAsTouched();
    this.checked.set(this.form.valid);
    this.changeDetector.detectChanges();
    form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }
}
