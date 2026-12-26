import { Injectable, inject } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { NotificationService } from './notification.service';
import UsernameDto from '../models/username-dto';
import GetUserDetailDto, { AccessTarget } from '../models/get-user-detail-dto';
import UserDetailDto from '../models/user-detail-dto';
import CreateUserDto from '../models/create-user-dto';
import { ErrorService } from './error.service';

const BASE_URL = environment.baseUrl + '/users';
const ROLES = ['Admin', 'Analyst', 'Driver', 'Manager', 'Supervisor'];

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private http = inject(HttpClient);
  private notificationService = inject(NotificationService);
  private errorService = inject(ErrorService);

  getUserNames(): Observable<UsernameDto[]> {
    return this.http.get<UsernameDto[]>(`${BASE_URL}/names`).pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          'Something went wrong trying to get the list of user names'
        );
      })
    );
  }

  getUser(id: string): Observable<GetUserDetailDto> {
    return this.http.get<GetUserDetailDto>(`${BASE_URL}/${id}`).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 303) {
          this.notificationService.showWarning('Password change required');
          return throwError(() => new Error('Request failed, password change required'));
        }

        if ([401, 403, 404].includes(error.status)) return throwError(() => error);

        this.notificationService.showError('Something went wrong, please try again.', 'Error');
        return throwError(
          () => new Error('Something went wrong trying to find the user with id: ' + id)
        );
      })
    );
  }

  orderRoles(currentRole: string): string[] {
    if (!ROLES.includes(currentRole)) {
      console.warn(`Failed to find role '${currentRole}' in roles list`);
      return ROLES;
    }

    const filteredRoles = [currentRole];
    filteredRoles.push(...ROLES.filter((value) => value !== currentRole));
    return filteredRoles;
  }

  updateUser(dto: Partial<UserDetailDto>, id: string): Observable<void> {
    // A complete account is structurally assignable to a partial profile.
    // Never forward read-only properties to the profile endpoint.
    const fields: (keyof UserDetailDto)[] = [
      'email',
      'addressRevision',
      'firstname',
      'lastname',
      'role',
      'revision',
    ];
    const patch = Object.fromEntries(
      fields.filter((key) => dto[key] !== undefined).map((key) => [key, dto[key]])
    );
    return this.http.patch<void>(`${BASE_URL}/${id}`, patch).pipe(
      catchError((error: HttpErrorResponse) => {
        // The edit form provides persistent recovery guidance for an outdated email or role.
        if (error.status === 409) return throwError(() => error);
        return this.errorService.errorResponse(
          error,
          'Something went wrong trying to update the user'
        );
      })
    );
  }

  createUser(dto: CreateUserDto): Observable<void> {
    return this.http.post<void>(BASE_URL, dto).pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          'Something went wrong trying to create a user'
        );
      })
    );
  }

  resetPointBalances(): Observable<void> {
    return this.http.patch<void>(BASE_URL + '/points/reset', null).pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          'Something went wrong trying to reset the point balances'
        );
      })
    );
  }

  deleteUser(id: string): Observable<void> {
    return this.http.delete<void>(`${BASE_URL}/${id}`).pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          'Something went wrong trying to delete the user with id: ' + id
        );
      })
    );
  }

  sendPointsBalance(id: string): Observable<void> {
    return this.http.get<void>(`${BASE_URL}/${id}/points`).pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          "Something went wrong trying to send the user's points balance. ID: " + id
        );
      })
    );
  }

  sendPointsBalanceAll(): Observable<void> {
    return this.http.get<void>(BASE_URL + '/points').pipe(
      catchError((error: HttpErrorResponse) => {
        return this.errorService.errorResponse(
          error,
          'Something went wrong trying to send each user their points balance'
        );
      })
    );
  }

  queueAccessEmail({ id, email, kind }: AccessTarget): Observable<void> {
    return this.http
      .post<void>(`${BASE_URL}/${id}/access`, { email, kind }, { observe: 'response' })
      .pipe(
        map(({ status }) => {
          if (status !== 202) throw new Error('Unexpected access request status');
        })
      );
  }
}
