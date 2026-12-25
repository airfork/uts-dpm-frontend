import { Component, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { DPMGroup } from '../../models/dpm-type';
import { DpmService } from '../../services/dpm.service';
import { AuthService } from '../../services/auth.service';
import { GenerateTitle } from '../../shared/title-helper';
import { NewDpmComponent } from '../new-dpm/new-dpm.component';
import { EditDpmsComponent } from '../edit-dpms/edit-dpms.component';

@Component({
  selector: 'app-dpm-page',
  imports: [NewDpmComponent, EditDpmsComponent],
  templateUrl: './dpm-page.component.html',
  styleUrl: './dpm-page.component.css',
})
export class DpmPageComponent {
  private auth = inject(AuthService);
  private editor = viewChild(EditDpmsComponent);
  readonly edit = signal(false);
  readonly groups = signal<DPMGroup[] | undefined>(undefined);
  readonly loadFailed = signal(false);
  readonly refresh = signal(false);

  constructor() {
    const title = inject(Title);
    const service = inject(DpmService);
    effect((cleanup) => {
      if (!this.refresh()) return;
      this.loadFailed.set(false);
      const request = service.getDpmGroups().subscribe({
        next: (groups) => {
          this.groups.set(groups);
          this.refresh.set(false);
        },
        error: () => {
          this.loadFailed.set(true);
          this.refresh.set(false);
        },
      });
      cleanup(() => request.unsubscribe());
    });
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const edit = params.get('tab') === 'edit' && this.isAdmin();
        if (!edit) this.editor()?.dismissConfirmation();
        else if (!this.groups()) this.refresh.set(true);
        this.edit.set(edit);
        title.setTitle(GenerateTitle(edit ? 'DPM types' : 'New DPM'));
      });
  }

  isAdmin() {
    return this.auth.userData.role === 'ADMIN';
  }
}
