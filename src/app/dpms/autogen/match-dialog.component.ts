import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { BatchPerson } from '../../models/autogen';
import { UserService } from '../../services/user.service';
import {
  IdentityLookupComponent,
  LookupOption,
} from '../../ui/autocomplete/identity-lookup.component';
import { ModalComponent } from '../../ui/modal/modal.component';
import { identity, ReviewedRow } from './batch-review';

@Component({
  selector: 'app-match-dialog',
  templateUrl: './match-dialog.component.html',
  imports: [ModalComponent, IdentityLookupComponent, FormsModule],
})
export class MatchDialogComponent {
  private readonly users = inject(UserService);
  private readonly destroy = inject(DestroyRef);
  readonly item = input.required<ReviewedRow>();
  readonly admin = input.required<boolean>();
  readonly count = input.required<number>();
  readonly closed = output<void>();
  readonly picked = output<BatchPerson | null>();
  protected readonly identity = identity;
  protected readonly options = signal<LookupOption[]>([]);
  protected readonly selected = signal<number | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly person = computed(() => {
    const option = this.options().find((row) => row.id === this.selected());
    return option ? { id: Number(option.id), name: option.label, label: option.detail } : undefined;
  });

  constructor() {
    this.load();
  }
  protected load() {
    this.loading.set(true);
    this.failed.set(false);
    this.users
      .getUserNames()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (names) => {
          this.options.set(
            names.map((row) => ({ id: row.id, label: row.name, detail: row.distinguishingLabel }))
          );
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }
}
