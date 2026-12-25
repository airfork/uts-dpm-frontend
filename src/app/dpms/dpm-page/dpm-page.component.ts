import { DestroyRef, Component, effect, OnInit, signal, inject, viewChild } from '@angular/core';
import { NgClass } from '@angular/common';
import { DPMGroup } from '../../models/dpm-type';
import { setDefaultDpmType } from '../shared/dpm-form.utils';
import { DpmService } from '../../services/dpm.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { first } from 'rxjs';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DpmTab } from '../../users/shared/tab.types';
import { Title } from '@angular/platform-browser';
import { GenerateTitle } from '../../shared/title-helper';
import { NewDpmComponent } from '../new-dpm/new-dpm.component';
import { EditDpmsComponent } from '../edit-dpms/edit-dpms.component';
import { PageHeaderComponent } from '../../ui/page-header/page-header.component';
import UsernameDto from '../../models/username-dto';
import { UserService } from '../../services/user.service';
import { AuthorizedDirective } from '../../auth/directives/authorized.directive';
import { Roles } from '../../auth/roles.types';
import { AuthService } from '../../services/auth.service';

const regex24HourTime = /^(?:[01][0-9]|2[0-3])[0-5][0-9](?::[0-5][0-9])?$/;
const editRoles: Roles[] = ['ADMIN'];

@Component({
  selector: 'app-dpm-page',
  imports: [NgClass, NewDpmComponent, EditDpmsComponent, AuthorizedDirective, PageHeaderComponent],
  templateUrl: './dpm-page.component.html',
  styleUrl: './dpm-page.component.css',
})
export class DpmPageComponent implements OnInit {
  private dpmService = inject(DpmService);
  private userService = inject(UserService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private titleService = inject(Title);

  private destroyRef = inject(DestroyRef);
  private editor = viewChild(EditDpmsComponent);
  restored = signal(false);
  typeUnavailable = signal(false);

  dpmGroups = signal<DPMGroup[]>([]);
  isGroupsLoaded = signal<boolean>(false);
  groupsNeedRefresh = signal(true);
  activeTab = signal({ new: true, edit: false });
  driverNames = signal<UsernameDto[]>([]);

  homeFormGroup = new FormGroup({
    dpmDate: new FormControl(new Date(), [Validators.required]),
    startTime: new FormControl('', [
      Validators.required,
      Validators.maxLength(4),
      Validators.minLength(4),
      Validators.pattern(regex24HourTime),
    ]),
    endTime: new FormControl('', [
      Validators.required,
      Validators.maxLength(4),
      Validators.minLength(4),
      Validators.pattern(regex24HourTime),
    ]),
    name: new FormControl('', [Validators.required]),
    block: new FormControl('', [Validators.required, Validators.maxLength(5)]),
    location: new FormControl('', [Validators.required, Validators.maxLength(5)]),
    type: new FormControl(0, [Validators.required, Validators.min(1)]),
    notes: new FormControl(''),
  });

  constructor() {
    effect(() => {
      if (this.groupsNeedRefresh()) this.getDpmGroups();
    });
  }

  ngOnInit() {
    const accountId = this.authService.userData.accountId;
    const draft = this.authService.draft;
    if (draft) {
      // A label from a previous session cannot identify the same account.
      this.homeFormGroup.patchValue({ ...draft, name: draft.attempt ? draft.name : '' });
      this.homeFormGroup.markAsDirty();
      this.restored.set(!draft.attempt);
    }
    this.homeFormGroup.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const values = this.homeFormGroup.dirty ? this.homeFormGroup.getRawValue() : undefined;
      if (!values) this.restored.set(false);
      if (!values || values.type) this.typeUnavailable.set(false);
      if (values && this.authService.draft?.attempt) return;
      this.authService.saveDraft(accountId, values);
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const edit = params.get('tab') === 'edit' && this.isAdmin();
      if (!edit && this.activeTab().edit) this.editor()?.dismissConfirmation();
      this.activeTab.set({ new: !edit, edit });
      this.titleService.setTitle(GenerateTitle(edit ? 'Edit DPMs' : 'New DPM'));
    });

    this.userService
      .getUserNames()
      .pipe(first(), takeUntilDestroyed(this.destroyRef))
      .subscribe((users) => this.driverNames.set(users));
  }

  activateTab(tab: DpmTab) {
    if (tab === 'edit' && !this.isAdmin()) return;
    // Render the tab only once the router has rechecked the current session.
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
    });
  }

  isAdmin(): boolean {
    return this.authService.userData.role === 'ADMIN';
  }

  private getDpmGroups() {
    if (!this.groupsNeedRefresh()) return;
    this.isGroupsLoaded.set(false);

    this.dpmService
      .getDpmGroups()
      .pipe(first(), takeUntilDestroyed(this.destroyRef))
      .subscribe((groups) => {
        this.dpmGroups.set(groups);
        this.isGroupsLoaded.set(true);
        this.groupsNeedRefresh.set(false);
        const selected = Number(this.homeFormGroup.controls.type.value);
        if (!selected && !this.restored()) setDefaultDpmType(groups, this.homeFormGroup);
        else if (!groups.some((group) => group.dpms.some((type) => Number(type.id) === selected))) {
          this.homeFormGroup.controls.type.setValue(null);
          this.typeUnavailable.set(true);
        }
      });
  }

  protected readonly editRoles = editRoles;
}
