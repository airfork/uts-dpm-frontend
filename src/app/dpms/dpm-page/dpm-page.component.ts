import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Title } from '@angular/platform-browser';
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
  readonly edit = signal(false);

  constructor() {
    const title = inject(Title);
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const edit = params.get('tab') === 'edit' && this.isAdmin();
        this.edit.set(edit);
        title.setTitle(GenerateTitle(edit ? 'DPM types' : 'New DPM'));
      });
  }

  isAdmin() {
    return this.auth.userData.role === 'ADMIN';
  }
}
