import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideToastr } from 'ngx-toastr';
import { By } from '@angular/platform-browser';
import { NewDpmComponent } from '../new-dpm/new-dpm.component';
import { ApiError } from '../../services/error.service';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { convertToParamMap, provideRouter } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';

import { AuthService } from '../../services/auth.service';
import { DpmService } from '../../services/dpm.service';
import { UserService } from '../../services/user.service';
import { DpmPageComponent } from './dpm-page.component';

describe('DpmPageComponent', () => {
  let component: DpmPageComponent;
  let fixture: ComponentFixture<DpmPageComponent>;

  let response: Subject<void>;
  const create = jasmine.createSpy();
  const query = new BehaviorSubject(convertToParamMap({}));
  const auth = {
    userData: { accountId: 2, role: 'ADMIN' },
    draft: { notes: 'private', type: 5 },
    saveDraft: jasmine.createSpy(),
  };
  beforeEach(async () => {
    response = new Subject<void>();
    create.calls.reset();
    create.and.returnValue(response);
    auth.saveDraft.calls.reset();
    query.next(convertToParamMap({}));
    await TestBed.configureTestingModule({
      imports: [DpmPageComponent],
      providers: [
        provideToastr(),
        { provide: AuthService, useValue: auth },
        {
          provide: DpmService,
          useValue: {
            create,
            getDpmColors: () => of([]),
            getDpmGroups: () =>
              of([
                {
                  id: '1',
                  groupName: 'A',
                  dpms: [
                    { id: 1, name: 'a', points: 0 },
                    { id: 5, name: 'b', points: 2 },
                  ],
                },
              ]),
          },
        },
        { provide: UserService, useValue: { getUserNames: () => of([]) } },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            params: of({}),
            queryParamMap: query,
            queryParams: of({}),
            snapshot: { params: {}, queryParams: {} },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DpmPageComponent);
    component = fixture.componentInstance;
  });

  it('restores an unsent form without replacing its type when groups arrive', () => {
    fixture.detectChanges();
    expect(component.homeFormGroup.controls.notes.value).toBe('private');
    expect(component.homeFormGroup.controls.type.value).toBe(5);
    expect(component.homeFormGroup.dirty).toBeTrue();
    component.homeFormGroup.patchValue({ block: '10' });
    expect(auth.saveDraft).toHaveBeenCalledWith(2, jasmine.objectContaining({ block: '10' }));
    component.homeFormGroup.reset();
    expect(auth.saveDraft).toHaveBeenCalledWith(2, undefined);
  });

  it('responds to edit and Back without remounting', () => {
    fixture.detectChanges();
    query.next(convertToParamMap({ tab: 'edit' }));
    expect(component.activeTab().edit).toBeTrue();
    query.next(convertToParamMap({}));
    expect(component.activeTab().new).toBeTrue();
  });

  function completeDraft() {
    fixture.detectChanges();
    component.driverNames.set([{ id: 8, name: 'Ray Test' }]);
    component.homeFormGroup.patchValue({
      name: 'Ray Test',
      block: 'B15',
      location: 'OFF',
      startTime: '2315',
      endTime: '0130',
    });
    fixture.detectChanges();
    return fixture.debugElement.query(By.directive(NewDpmComponent))
      .componentInstance as NewDpmComponent;
  }

  it('prevents repeat activation and preserves unconfirmed work until explicit reset', () => {
    const form = completeDraft();
    form.onSubmit();
    form.onSubmit();
    expect(create).toHaveBeenCalledTimes(1);
    expect(form.sending()).toBeTrue();
    response.error(new ApiError(new HttpErrorResponse({ status: 0 }), 'Disconnected'));
    fixture.detectChanges();
    expect(form.uncertain()).toBeTrue();
    form.onSubmit();
    expect(create).toHaveBeenCalledTimes(1);
    spyOn(window, 'confirm').and.returnValues(false, true);
    form.resetForm();
    expect(form.uncertain()).toBeTrue();
    form.resetForm();
    expect(form.uncertain()).toBeFalse();
    expect(component.homeFormGroup.pristine).toBeTrue();
  });

  it('requires a unique label and a loaded catalog and permits reset without a catalog', () => {
    const form = completeDraft();
    expect(form.canSubmit()).toBeTrue();
    component.driverNames.set([
      { id: 8, name: 'Ray Test' },
      { id: 10, name: 'Ray Test' },
    ]);
    fixture.detectChanges();
    expect(form.canSubmit()).toBeFalse();
    component.driverNames.set([{ id: 8, name: 'Ray Test' }]);
    component.isGroupsLoaded.set(false);
    fixture.detectChanges();
    expect(form.canSubmit()).toBeFalse();
    component.dpmGroups.set([]);
    fixture.detectChanges();
    form.resetForm();
    expect(component.homeFormGroup.controls.type.value).toBeNull();
  });

  it('retains the fields after a definite rejection and requires fresh driver selection', () => {
    const form = completeDraft();
    form.onSubmit();
    response.error(new ApiError(new HttpErrorResponse({ status: 409 }), 'Stale'));
    fixture.detectChanges();
    expect(form.canSubmit()).toBeFalse();
    expect(component.homeFormGroup.controls.name.value).toBe('');
    expect(component.homeFormGroup.controls.block.value).toBe('B15');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
