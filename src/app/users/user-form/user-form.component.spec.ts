import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError, Subject } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { UserFormComponent } from './user-form.component';
import { UserService } from '../../services/user.service';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import GetUserDetailDto from '../../models/get-user-detail-dto';

describe('UserFormComponent', () => {
  let component: UserFormComponent;
  let fixture: ComponentFixture<UserFormComponent>;
  let userServiceSpy: jasmine.SpyObj<UserService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let notificationServiceSpy: jasmine.SpyObj<NotificationService>;

  const mockUserDetail: GetUserDetailDto = {
    addressRevision: 0,
    accessKind: 'RESET',
    email: 'john@example.com',
    firstname: 'John',
    lastname: 'Doe',
    points: 50,
    role: 'Driver',
    manager: 'Manager Smith',
    fullTime: true,
    managerId: 15,
    revision: 4,
    reportCount: 0,
  };

  const account = {
    role: 'Manager',
    pending: 0,
    points: 0,
    managerId: 15,
    assignedToMe: false,
    fullTime: false,
  };

  const people = [
    { ...account, id: 15, name: 'Sam Lee', distinguishingLabel: 'North', eligible: true },
    { ...account, id: 16, name: 'Sam Lee', distinguishingLabel: 'South', eligible: true },
    { ...account, id: 17, name: 'Sam Lee', distinguishingLabel: 'East', eligible: false },
  ];

  beforeEach(async () => {
    userServiceSpy = jasmine.createSpyObj('UserService', [
      'orderRoles',
      'updateUser',
      'createUser',
    ]);
    userServiceSpy.orderRoles.and.returnValue([
      'Driver',
      'Admin',
      'Analyst',
      'Manager',
      'Supervisor',
    ]);
    userServiceSpy.updateUser.and.returnValue(of(void 0));
    userServiceSpy.createUser.and.returnValue(of(void 0));

    let saved: unknown;
    authServiceSpy = jasmine.createSpyObj('AuthService', ['taskState', 'rememberTask'], {
      userData: { accountId: 77, username: 'admin@example.com', token: '', role: '', exp: 0 },
    });

    authServiceSpy.rememberTask.and.callFake((_, _owner, value) => {
      saved = value;
    });
    authServiceSpy.taskState.and.callFake(<T>() => saved as T | undefined);
    notificationServiceSpy = jasmine.createSpyObj('NotificationService', [
      'showSuccess',
      'showError',
      'showWarning',
      'showInfo',
    ]);

    await TestBed.configureTestingModule({
      imports: [UserFormComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UserService, useValue: userServiceSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: NotificationService, useValue: notificationServiceSpy },
      ],
    }).compileComponents();

    // Suppress console.error in tests
    spyOn(console, 'error');
  });

  describe('create layout', () => {
    beforeEach(() => {
      fixture = TestBed.createComponent(UserFormComponent);
      component = fixture.componentInstance;
      component.layout = 'create';
      fixture.componentRef.setInput('managers', people);
      fixture.detectChanges();
    });

    it('should create', () => {
      expect(component).toBeTruthy();
    });

    it('explains the optional setup invitation', () => {
      expect(fixture.nativeElement.textContent).toContain('optional setup link');
    });

    it('should initialize roles on create layout', () => {
      expect(userServiceSpy.orderRoles).toHaveBeenCalledWith('Driver');
      expect(component.roles().length).toBe(5);
    });

    it('requires an explicit manager identity even on Enter', () => {
      component.userFormGroup.patchValue({
        email: 'new@example.org',
        firstname: 'River',
        lastname: 'Lee',
      });
      fixture.componentRef.setInput('managers', people);
      fixture.detectChanges();
      component.onSubmit();
      expect(userServiceSpy.createUser).not.toHaveBeenCalled();
      expect(component.userFormGroup.get('managerId')?.value).toBeNull();
      expect(component.email?.value).toBe('new@example.org');
      expect(component.userFormGroup.get('role')?.value).toBe('Driver');
    });

    it('distinguishes matching names and sends only the chosen eligible ID, then clears it', () => {
      fixture.componentRef.setInput('managers', people);
      fixture.detectChanges();
      component.userFormGroup.patchValue({
        email: 'new@example.org',
        firstname: 'River',
        lastname: 'Lee',
      });
      fixture.nativeElement.querySelector('#manager-select').click();
      fixture.detectChanges();
      const options = fixture.nativeElement.querySelectorAll('[role=option]');
      expect(options.length).toBe(2);
      expect(options[1].textContent).toContain('South');
      options[1].click();
      component.onSubmit();
      expect(userServiceSpy.createUser.calls.first().args[0]).toEqual(
        jasmine.objectContaining({ managerId: 16 })
      );
      expect(userServiceSpy.createUser.calls.first().args[0]).not.toEqual(
        jasmine.objectContaining({ manager: jasmine.anything() })
      );
      expect(component.userFormGroup.get('managerId')?.value).toBeNull();
    });

    it('retains a draft and clears an invalidated manager on roster refresh', () => {
      fixture.componentRef.setInput('managers', people);
      fixture.detectChanges();
      component.userFormGroup.patchValue({
        email: 'new@example.org',
        firstname: 'New',
        lastname: 'User',
      });
      component.userFormGroup.get('managerId')?.setValue(15);
      fixture.componentRef.setInput('managers', [...people].reverse());
      fixture.detectChanges();
      expect(component.userFormGroup.get('managerId')?.value).toBe(15);
      fixture.componentRef.setInput('managers', people.slice(1));
      fixture.detectChanges();
      expect(component.email?.value).toBe('new@example.org');
      expect(component.userFormGroup.get('managerId')?.value).toBeNull();
      expect(component.isButtonDisabled()).toBeTrue();
    });

    it('restores an eligible manager by ID and never retries an interrupted create', () => {
      const pending = new Subject<void>();
      userServiceSpy.createUser.and.returnValue(pending);
      component.userFormGroup.patchValue({
        firstname: 'River',
        lastname: 'Lee',
        email: 'new@example.org',
        managerId: 16,
        fullTime: true,
        role: 'Supervisor',
      });
      component.onSubmit();
      fixture.destroy();
      fixture = TestBed.createComponent(UserFormComponent);
      component = fixture.componentInstance;
      component.layout = 'create';
      fixture.componentRef.setInput('managers', [...people].reverse());
      fixture.detectChanges();
      expect(component.userFormGroup.value.managerId).toBe(16);
      expect(component.userFormGroup.value.role).toBe('Supervisor');
      expect(component.waiting()).toBeFalse();
      expect(userServiceSpy.createUser).toHaveBeenCalledTimes(1);
      component.resetForm();
      expect(authServiceSpy.taskState('admin')).toBeFalsy();
    });

    it('describes an invalid email beside the field', () => {
      const email = fixture.nativeElement.querySelector('#userEmail');
      email.value = 'wrong';
      email.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(email.getAttribute('aria-invalid')).toBe('true');
      expect(
        fixture.nativeElement.querySelector('#' + email.getAttribute('aria-describedby'))
          .textContent
      ).toContain('valid email');
    });

    it('should have waiting signal as false initially', () => {
      expect(component.waiting()).toBe(false);
    });

    describe('form validation', () => {
      it('should require email', () => {
        expect(component.email?.hasError('required')).toBe(true);
      });

      it('should validate email format', () => {
        component.email?.setValue('invalid-email');
        expect(component.email?.hasError('email')).toBe(true);
      });

      it('should accept valid email', () => {
        component.email?.setValue('test@example.com');
        expect(component.email?.hasError('email')).toBe(false);
      });

      it('should require firstname', () => {
        expect(component.firstname?.hasError('required')).toBe(true);
      });

      it('should require lastname', () => {
        expect(component.lastname?.hasError('required')).toBe(true);
      });
    });

    describe('onSubmit for create', () => {
      beforeEach(() => {
        component.userFormGroup.patchValue({
          email: 'new@example.com',
          firstname: 'New',
          lastname: 'User',
          managerId: 15,
          role: 'Driver',
          fullTime: true,
        });
      });

      it('requires nonblank first and last names to create an account', () => {
        component.userFormGroup.patchValue({ firstname: '  ', lastname: '\t' });
        component.userFormGroup.markAllAsTouched();
        expect(component.getFirstnameValidationMessages()).toContain('required');
        expect(component.getLastnameValidationMessages()).toContain('required');
        component.onSubmit();
        expect(userServiceSpy.createUser).not.toHaveBeenCalled();
      });

      it('queues one invitation even when create is activated twice', () => {
        const pending = new Subject<void>();
        userServiceSpy.createUser.and.returnValue(pending);
        component.onSubmit();
        component.onSubmit();
        expect(component.waiting()).toBeTrue();
        expect(userServiceSpy.createUser).toHaveBeenCalledTimes(1);
        pending.next();
        expect(component.waiting()).toBeFalse();
      });

      it('should call createUser with correct DTO', () => {
        component.onSubmit();

        expect(userServiceSpy.createUser).toHaveBeenCalledWith({
          email: 'new@example.com',
          firstname: 'New',
          lastname: 'User',
          managerId: 15,
          role: 'Driver',
          fullTime: true,
        });
      });

      it('should show success notification on create', () => {
        component.onSubmit();

        expect(notificationServiceSpy.showSuccess).toHaveBeenCalledWith('User created');
      });

      it('should reset form after create', () => {
        component.onSubmit();

        expect(component.userFormGroup.get('email')?.value).toBeNull();
        expect(component.userFormGroup.get('firstname')?.value).toBeNull();
      });

      it('should show error for duplicate email (422)', () => {
        const error = new HttpErrorResponse({
          status: 422,
          statusText: 'Unprocessable Entity',
        });
        userServiceSpy.createUser.and.returnValue(throwError(() => error));

        component.onSubmit();

        expect(notificationServiceSpy.showError).toHaveBeenCalledWith(
          'A user with this email/username already exists',
          'Error'
        );
      });

      it('clears the roster on a lost admin session during creation', () => {
        const lost = jasmine.createSpy('access lost');
        component.accessLost.subscribe(lost);
        userServiceSpy.createUser.and.returnValue(
          throwError(() => new HttpErrorResponse({ status: 403 }))
        );
        component.onSubmit();
        expect(lost).toHaveBeenCalledTimes(1);
        expect(notificationServiceSpy.showSuccess).not.toHaveBeenCalled();
      });

      it('withdraws a rejected manager choice, keeps the account draft and requires a new selection', () => {
        const refresh = jasmine.createSpy('refresh managers');
        component.refreshManagers.subscribe(refresh);
        userServiceSpy.createUser.and.returnValue(
          throwError(() => new HttpErrorResponse({ status: 400 }))
        );
        component.onSubmit();
        fixture.detectChanges();
        expect(component.email?.value).toBe('new@example.com');
        expect(component.userFormGroup.controls.managerId.value).toBeNull();
        expect(component.isButtonDisabled()).toBeTrue();
        expect(fixture.nativeElement.textContent).toContain('Choose a manager again');
        expect(refresh).toHaveBeenCalledTimes(1);
        expect(notificationServiceSpy.showSuccess).not.toHaveBeenCalled();
      });

      it('should show generic error for other failures', () => {
        const error = new HttpErrorResponse({
          status: 500,
          statusText: 'Server Error',
        });
        userServiceSpy.createUser.and.returnValue(throwError(() => error));

        component.onSubmit();

        expect(notificationServiceSpy.showError).toHaveBeenCalledWith(
          'Something went wrong, please try again',
          'Error'
        );
      });
    });

    describe('isButtonDisabled', () => {
      it('should be disabled when form is invalid', () => {
        expect(component.isButtonDisabled()).toBe(true);
      });

      it('should be enabled when form is valid', () => {
        component.userFormGroup.patchValue({
          email: 'test@example.com',
          firstname: 'Test',
          lastname: 'User',
          managerId: 15,
          role: 'Driver',
          fullTime: true,
        });
        expect(component.isButtonDisabled()).toBe(false);
      });
    });
  });

  describe('edit layout', () => {
    beforeEach(() => {
      fixture = TestBed.createComponent(UserFormComponent);
      component = fixture.componentInstance;
      component.layout = 'edit';
      component.userInfo = { user: mockUserDetail, id: '1' };
      fixture.detectChanges();
    });

    it('should create', () => {
      expect(component).toBeTruthy();
    });

    function reopen(id: string, user = mockUserDetail) {
      fixture.destroy();
      fixture = TestBed.createComponent(UserFormComponent);
      component = fixture.componentInstance;
      component.userInfo = { user, id };
      fixture.detectChanges();
    }

    it('recovers only the selected account edits and forgets them after save or reset', () => {
      component.userFormGroup.patchValue({ firstname: 'Unsaved', email: 'next@example.org' });
      reopen('2');
      expect(component.firstname?.value).toBe('John');
      component.lastname?.setValue('Another draft');
      reopen('1');
      expect(component.firstname?.value).toBe('Unsaved');
      expect(userServiceSpy.updateUser).not.toHaveBeenCalled();
      component.onSubmit();
      expect(userServiceSpy.updateUser).toHaveBeenCalledOnceWith(
        { firstname: 'Unsaved', email: 'next@example.org', addressRevision: 0 },
        '1'
      );
      reopen('1');
      expect(component.firstname?.value).toBe('John');
      reopen('2');
      expect(component.lastname?.value).toBe('Another draft');
      component.resetForm();
      reopen('2');
      expect(component.lastname?.value).toBe('Doe');
    });

    it('does not restore against an unversioned profile', () => {
      const malformed = { ...mockUserDetail, revision: Infinity, addressRevision: Infinity };
      reopen('1', malformed);
      component.email?.setValue('unsaved@example.org');
      reopen('1', malformed);
      expect(component.email?.value).toBe('john@example.com');
    });

    for (const change of [{ revision: 5 }, { addressRevision: 1 }]) {
      it('does not rebase interrupted edits after a change to ' + Object.keys(change)[0], () => {
        component.email?.setValue('unsaved@example.org');
        reopen('1', { ...mockUserDetail, ...change });
        expect(component.email?.value).toBe('john@example.com');
        expect(component.isButtonDisabled()).toBeTrue();
        expect(fixture.nativeElement.textContent).toContain('profile changed');
      });
    }

    it('should load user data', () => {
      expect(component.user()).toEqual(mockUserDetail);
      expect(component.userId()).toBe('1');
    });

    it('should initialize roles with user current role first', () => {
      expect(userServiceSpy.orderRoles).toHaveBeenCalledWith('Driver');
    });

    it('should populate form with user data', () => {
      expect(component.userFormGroup.get('email')?.value).toBe('john@example.com');
      expect(component.userFormGroup.get('firstname')?.value).toBe('John');
      expect(component.userFormGroup.get('lastname')?.value).toBe('Doe');
      expect(component.userFormGroup.get('points')).toBeNull();
      expect(component.userFormGroup.get('fullTime')).toBeNull();
      expect(fixture.nativeElement.querySelector('#points,#fullTimeCheckBox')).toBeNull();
    });

    it('should log error if userInfo is not provided', () => {
      const newFixture = TestBed.createComponent(UserFormComponent);
      const newComponent = newFixture.componentInstance;
      newComponent.layout = 'edit';
      // Don't set userInfo
      newFixture.detectChanges();

      expect(console.error).toHaveBeenCalledWith(
        'User and id must be passed in if using the edit layout'
      );
    });

    describe('hasFormChanged', () => {
      it('should return false when no changes made', () => {
        expect(component.hasFormChanged()).toBe(false);
      });

      it('should return true when form value changed', () => {
        component.userFormGroup.patchValue({ firstname: 'Jane' });
        expect(component.hasFormChanged()).toBe(true);
      });
    });

    describe('hasFieldChanged', () => {
      it('should return false when field unchanged', () => {
        expect(component.hasFieldChanged('email')).toBe(false);
      });

      it('should return true when field changed', () => {
        component.userFormGroup.patchValue({ email: 'new@example.com' });
        expect(component.hasFieldChanged('email')).toBe(true);
      });
    });

    describe('resetForm', () => {
      it('should restore original values', () => {
        component.userFormGroup.patchValue({ firstname: 'Changed' });
        expect(component.hasFormChanged()).toBe(true);

        component.resetForm();

        expect(component.userFormGroup.get('firstname')?.value).toBe('John');
        expect(component.hasFormChanged()).toBe(false);
      });
    });

    describe('onSubmit for edit', () => {
      beforeEach(() => {
        component.userFormGroup.patchValue({ firstname: 'Updated' });
      });

      it('prevents a whitespace-only name from overwriting a profile', () => {
        component.userFormGroup.patchValue({ firstname: '   ', lastname: '\t ' });
        component.onSubmit();
        expect(component.isButtonDisabled()).toBeTrue();
        expect(userServiceSpy.updateUser).not.toHaveBeenCalled();
      });

      it('should call updateUser service', () => {
        component.onSubmit();
        expect(userServiceSpy.updateUser).toHaveBeenCalled();
      });

      it('patches only changed fields so a name edit cannot overwrite a concurrent email or points change', () => {
        component.userFormGroup.patchValue({ email: 'edited@example.com' });
        component.userFormGroup.patchValue({ email: mockUserDetail.email });
        component.onSubmit();

        expect(userServiceSpy.updateUser).toHaveBeenCalledWith({ firstname: 'Updated' }, '1');
      });

      it('includes only the edited profile fields and matching revisions', () => {
        component.userFormGroup.patchValue({ email: 'new@example.com', role: 'Manager' });
        component.onSubmit();
        expect(userServiceSpy.updateUser).toHaveBeenCalledWith(
          {
            firstname: 'Updated',
            email: 'new@example.com',
            addressRevision: 0,
            role: 'Manager',
            revision: 4,
          },
          '1'
        );
      });

      it('retains the draft and shows no success when the server rejects an email', () => {
        const saved = jasmine.createSpy('saved');
        component.profileSaved.subscribe(saved);
        userServiceSpy.updateUser.and.returnValue(
          throwError(() => new HttpErrorResponse({ status: 422 }))
        );
        component.userFormGroup.patchValue({ email: 'taken@example.com' });
        component.onSubmit();

        expect(component.email?.value).toBe('taken@example.com');
        expect(component.hasFormChanged()).toBeTrue();
        expect(component.waiting()).toBeFalse();
        expect(notificationServiceSpy.showSuccess).not.toHaveBeenCalled();
        expect(saved).not.toHaveBeenCalled();
      });

      it('should show success notification', () => {
        component.onSubmit();

        expect(notificationServiceSpy.showSuccess).toHaveBeenCalledWith('User updated');
      });

      it('should set waiting to false after completion', () => {
        component.onSubmit();

        expect(component.waiting()).toBe(false);
      });

      it('should update original values after save', () => {
        component.onSubmit();

        // After save, the new values become the "original" values
        expect(component.hasFormChanged()).toBe(false);
      });

      it('should set waiting to false on error', () => {
        const error = new HttpErrorResponse({
          status: 500,
          statusText: 'Server Error',
        });
        userServiceSpy.updateUser.and.returnValue(throwError(() => error));

        component.onSubmit();

        expect(component.waiting()).toBe(false);
      });
    });

    describe('isButtonDisabled', () => {
      it('should be disabled when form is invalid', () => {
        component.userFormGroup.patchValue({ email: 'invalid' });
        expect(component.isButtonDisabled()).toBe(true);
      });

      it('should be disabled when form is valid but unchanged', () => {
        expect(component.isButtonDisabled()).toBe(true);
      });

      it('should be enabled when form is valid and changed', () => {
        component.userFormGroup.patchValue({ firstname: 'Changed' });
        expect(component.isButtonDisabled()).toBe(false);
      });
    });

    describe('role control for self-editing', () => {
      it('should disable role control when editing own profile', () => {
        const selfUser = { ...mockUserDetail, email: 'new-admin@example.com' };
        const selfFixture = TestBed.createComponent(UserFormComponent);
        const selfComponent = selfFixture.componentInstance;
        selfComponent.layout = 'edit';
        selfComponent.userInfo = { user: selfUser, id: '77' };
        selfFixture.detectChanges();

        expect(selfComponent.userFormGroup.get('role')?.disabled).toBe(true);
      });
    });
  });

  describe('validation message methods', () => {
    beforeEach(() => {
      fixture = TestBed.createComponent(UserFormComponent);
      component = fixture.componentInstance;
      component.layout = 'create';
      fixture.componentRef.setInput('managers', people);
      fixture.detectChanges();
    });

    describe('getEmailValidationMessages', () => {
      it('should return empty string when valid', () => {
        component.email?.setValue('test@example.com');
        expect(component.getEmailValidationMessages()).toBe('');
      });

      it('should return required message when empty', () => {
        component.email?.markAsTouched();
        expect(component.getEmailValidationMessages()).toBe('Email is required');
      });

      it('should return invalid email message', () => {
        component.email?.setValue('invalid');
        component.email?.markAsTouched();
        expect(component.getEmailValidationMessages()).toBe('Input is not a valid email address');
      });
    });

    describe('getFirstnameValidationMessages', () => {
      it('should return empty string when valid', () => {
        component.firstname?.setValue('John');
        expect(component.getFirstnameValidationMessages()).toBe('');
      });

      it('should return required message when empty', () => {
        component.firstname?.markAsTouched();
        expect(component.getFirstnameValidationMessages()).toBe('First name is required');
      });
    });

    describe('getLastnameValidationMessages', () => {
      it('should return empty string when valid', () => {
        component.lastname?.setValue('Doe');
        expect(component.getLastnameValidationMessages()).toBe('');
      });

      it('should return required message when empty', () => {
        component.lastname?.markAsTouched();
        expect(component.getLastnameValidationMessages()).toBe('Last name is required');
      });
    });
  });

  describe('hasErrors', () => {
    beforeEach(() => {
      fixture = TestBed.createComponent(UserFormComponent);
      component = fixture.componentInstance;
      component.layout = 'create';
      fixture.componentRef.setInput('managers', people);
      fixture.detectChanges();
    });

    it('should return false for null control', () => {
      expect(component.hasErrors(null)).toBe(false);
    });

    it('should return false when control is valid', () => {
      component.email?.setValue('test@example.com');
      expect(component.hasErrors(component.email)).toBe(false);
    });

    it('should return false when invalid but pristine and untouched', () => {
      expect(component.hasErrors(component.email)).toBe(false);
    });

    it('should return true when invalid and touched', () => {
      component.email?.markAsTouched();
      expect(component.hasErrors(component.email)).toBe(true);
    });
  });

  describe('getters', () => {
    beforeEach(() => {
      fixture = TestBed.createComponent(UserFormComponent);
      component = fixture.componentInstance;
      component.layout = 'create';
      fixture.componentRef.setInput('managers', people);
      fixture.detectChanges();
    });

    it('should return email control', () => {
      expect(component.email).toBe(component.userFormGroup.get('email'));
    });

    it('should return firstname control', () => {
      expect(component.firstname).toBe(component.userFormGroup.get('firstname'));
    });

    it('should return lastname control', () => {
      expect(component.lastname).toBe(component.userFormGroup.get('lastname'));
    });
  });
});
