import { Component, OnInit, signal, inject } from '@angular/core';
import { AutogenService } from '../../services/autogen.service';
import { NotificationService } from '../../services/notification.service';
import { first } from 'rxjs';
import AutogenDpm from '../../models/autogen-dpm';
import { TooltipDirective } from '../../shared/directives/tooltip.directive';
import { ButtonComponent } from '../../ui/button/button.component';
import { PageHeaderComponent } from '../../ui/page-header/page-header.component';
import {
  SkeletonComponent,
  TableSkeletonComponent,
  CardSkeletonComponent,
} from '../../ui/skeleton';

@Component({
  selector: 'app-autogen',
  templateUrl: './autogen.component.html',
  imports: [
    TooltipDirective,
    ButtonComponent,
    PageHeaderComponent,
    SkeletonComponent,
    TableSkeletonComponent,
    CardSkeletonComponent,
  ],
})
export class AutogenComponent implements OnInit {
  private autogenService = inject(AutogenService);
  private notificationService = inject(NotificationService);

  autogenDpms = signal<AutogenDpm[]>([]);
  loading = signal(true);
  submittedTime = signal<string | null>(null);
  empty = signal(false);
  unavailable = signal(false);

  ngOnInit() {
    this.load();
  }

  load() {
    this.unavailable.set(false);
    this.loading.set(true);
    this.autogenService
      .getAutogenDpms()
      .pipe(first())
      .subscribe({
        next: (wrapper) => {
          this.submittedTime.set(wrapper.submitted ?? null);
          this.empty.set(wrapper.dpms.length === 0);
          this.autogenDpms.set(wrapper.dpms);
          this.loading.set(false);
        },
        error: () => this.unavailable.set(true),
      });
  }

  onSubmit() {
    if (this.empty() || this.submittedTime() || this.loading()) return;
    this.empty.set(true);
    this.autogenService
      .submit()
      .pipe(first())
      .subscribe({
        next: () => {
          this.notificationService.showSuccess('Submitted DPMs!');
          this.autogenDpms.set([]);
          this.load();
        },
        error: () => this.unavailable.set(true),
      });
  }

  getPositiveCount(): number {
    return this.autogenDpms().filter((dpm) => dpm.positive).length;
  }

  getNegativeCount(): number {
    return this.autogenDpms().filter((dpm) => !dpm.positive).length;
  }

  getStatusText(dpm: AutogenDpm, maxLength = 12): string {
    const type = dpm.type.toLowerCase();
    // Known types with friendly display names
    if (type.includes('dns') || type.includes('did not show')) {
      return 'No Show';
    }
    if (type.includes('picked up') || type.includes('pickup')) {
      return 'Picked Up';
    }
    // Fallback: use the actual type name, truncated if needed
    if (dpm.type.length <= maxLength) {
      return dpm.type;
    }
    return dpm.type.substring(0, maxLength - 1).trim() + '…';
  }

  getInitials(name: string): string {
    return name
      .split(' ')
      .map((part) => part.charAt(0))
      .join('')
      .substring(0, 2)
      .toUpperCase();
  }
}
