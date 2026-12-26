import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import jwtDecode from 'jwt-decode';
import { catchError, map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { bindReturn, consumeReturn, isBookmark, storeReturn } from '../auth/return-intent';
import { access } from '../ui/navbar/navigation';
import { landingFor, landings, Roles } from '../auth/roles.types';
import ChangePasswordDto from '../models/change-password-dto';
import TokenPayload from '../models/token-payload';
import UserData, { Session } from '../models/user-data';

const BASE_URL = environment.baseUrl + '/auth';

type Task =
  | 'entry'
  | 'exports'
  | 'catalog'
  | 'autogen'
  | 'review'
  | 'admin'
  | 'directory'
  | 'staffHistory'
  | 'transfer'
  | 'balance'
  | 'adminJobs';

export interface DpmDraft {
  recipientId?: number | null;
  groupId?: number | null;
  groupRevision?: number | null;
  typeId?: number | null;
  typeRevision?: number | null;
  date?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  driver?: string | null;
  block?: string | null;
  location?: string | null;
  typeName?: string | null;
  notes?: string | null;
  requestId?: string | null;
}

interface ReturnIntent {
  url: string;
  roles: Roles[];
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private identity = signal(new UserData());
  private owner?: number;
  private pending?: ReturnIntent;
  private active?: ReturnIntent;
  private savedDraft?: DpmDraft;
  private tasks = new Map<Task, { value: unknown; dirty: boolean; role: UserData['role'] }>();
  private timer?: number;
  private token = localStorage.getItem('token');
  private epoch = 0;
  private lockedToken: string | null = null;

  get userData() {
    return this.identity();
  }
  get generation() {
    return this.epoch;
  }

  constructor() {
    for (const key of ['role', 'username', 'exp']) localStorage.removeItem(key);
    const checkStorage = (event: StorageEvent) => {
      if (
        (event.key === null || event.key === 'token') &&
        localStorage.getItem('token') !== (this.token ?? this.lockedToken)
      )
        this.lockTab();
    };
    const checkTime = () => {
      if (this.userData.token) this.isAuthenticated();
    };
    const warnOnUnload = (event: BeforeUnloadEvent) => {
      if (this.unsaved) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener('beforeunload', warnOnUnload);
    window.addEventListener('storage', checkStorage);
    window.addEventListener('pageshow', checkTime);
    document.addEventListener('visibilitychange', checkTime);
    inject(DestroyRef).onDestroy(() => {
      window.clearTimeout(this.timer);
      window.removeEventListener('beforeunload', warnOnUnload);
      window.removeEventListener('storage', checkStorage);
      window.removeEventListener('pageshow', checkTime);
      document.removeEventListener('visibilitychange', checkTime);
    });
  }

  get draft() {
    return this.userData.accountId === this.owner && !this.userData.changeRequired
      ? this.savedDraft
      : undefined;
  }

  saveDraft(accountId: number, draft?: DpmDraft) {
    if (
      accountId === this.owner &&
      this.userData.accountId === accountId &&
      !this.userData.changeRequired &&
      this.userData.role !== 'DRIVER'
    ) {
      this.savedDraft = draft;
    }
  }

  // Private UI state lives only in this tab. Never revive a confirmation.
  rememberTask(task: Task, accountId: number, value: unknown, dirty: boolean) {
    if (!this.canRestore(task, accountId)) return;
    if (value == null) this.tasks.delete(task);
    else this.tasks.set(task, { value, dirty, role: this.userData.role });
  }

  taskState<T>(task: Task): T | undefined {
    return this.canRestore(task, this.userData.accountId)
      ? (this.tasks.get(task)?.value as T | undefined)
      : undefined;
  }

  private canRestore(task: Task, accountId: number) {
    const { role, changeRequired } = this.userData;
    return (
      accountId === this.owner &&
      this.userData.accountId === accountId &&
      !changeRequired &&
      role !== '' &&
      access[task].includes(role)
    );
  }

  remember(url: string, roles: Roles[]) {
    this.pending =
      isBookmark(url) || /^\/users\/[1-9]\d{0,15}\?tab=dpms#history$/.test(url)
        ? { url, roles }
        : undefined;
    storeReturn(url, this.owner);
  }

  entered(url: string, roles: Roles[]) {
    this.pending = undefined;
    storeReturn();
    this.active = { url, roles };
  }

  destination(): string {
    const { role, changeRequired } = this.userData;
    if (!role) return '/login';
    if (changeRequired) return '/passwordChange';
    const target = this.pending;
    this.pending = undefined;
    const restored = consumeReturn(this.userData.accountId);
    return target?.url ?? restored ?? landingFor(role);
  }

  login(username: string, password: string): Observable<{ token: string }> {
    const generation = ++this.epoch;
    const before = localStorage.getItem('token');
    return this.http.post<{ token: string }>(BASE_URL + '/login', { username, password }).pipe(
      switchMap(({ token }) => this.verify(token, generation, before)),
      map(({ token }) => ({ token }))
    );
  }

  // A token on disk is only a credential. Never authorize using its role.
  refresh(): Observable<UserData | null> {
    if (!this.token) return of(null);
    if (!this.storageMatches()) return of(null);
    const generation = this.epoch;
    return this.verify(this.token, generation, this.token).pipe(
      catchError(() => {
        if (this.epoch === generation) this.reset(false);
        return of(null);
      })
    );
  }

  private verify(token: string, generation: number, before: string | null): Observable<UserData> {
    const current = () => generation === this.epoch && before === localStorage.getItem('token');
    if (!current()) return throwError(() => new Error('Session changed'));
    let payload: TokenPayload;
    try {
      payload = jwtDecode<TokenPayload>(token);
    } catch {
      return throwError(() => new Error('Invalid token'));
    }
    if (
      !Number.isSafeInteger(payload.accountId) ||
      !Number.isSafeInteger(payload.exp) ||
      payload.exp * 1000 <= Date.now()
    ) {
      return throwError(() => new Error('Sign in again'));
    }
    return this.http
      .get<Session>(BASE_URL + '/session', { headers: { Authorization: 'Bearer ' + token } })
      .pipe(
        map((session) => {
          if (
            !current() ||
            payload.exp * 1000 <= Date.now() ||
            session.accountId !== payload.accountId ||
            !Object.keys(landings).includes(session.role) ||
            typeof session.changeRequired !== 'boolean' ||
            typeof session.name !== 'string' ||
            typeof session.username !== 'string'
          ) {
            throw new Error('Session could not be verified');
          }
          if (this.owner !== undefined && this.owner !== session.accountId) this.forget();
          if (
            this.owner !== undefined &&
            this.pending &&
            !this.pending.roles.includes(session.role)
          ) {
            this.pending = undefined;
            storeReturn();
          }
          if (session.changeRequired) bindReturn(session.accountId);
          if (!access.entry.includes(session.role)) this.savedDraft = undefined;
          for (const [task, saved] of this.tasks) {
            const scopeChanged =
              ((task === 'directory' || task === 'staffHistory') && saved.role !== session.role) ||
              // An AutoGen draft may include changes to previously confirmed links.
              (task === 'autogen' && saved.role === 'ADMIN' && session.role !== 'ADMIN');
            if (scopeChanged || !access[task].includes(session.role)) this.tasks.delete(task);
          }
          if (
            this.userData.role !== session.role ||
            this.userData.changeRequired !== session.changeRequired
          )
            this.epoch++;
          this.owner = session.accountId;
          if (before !== token) localStorage.setItem('token', token);
          this.lockedToken = null;
          this.token = token;
          const user = { ...session, token, exp: payload.exp };
          this.identity.set(user);
          this.scheduleExpiry();
          return user;
        })
      );
  }

  private scheduleExpiry() {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(
      () => {
        if (this.isAuthenticated()) this.scheduleExpiry();
      },
      Math.min(2147483647, this.userData.exp * 1000 - Date.now())
    );
  }

  private storageMatches() {
    if (this.token === localStorage.getItem('token')) return true;
    this.lockTab();
    return false;
  }

  private rememberActive() {
    if (!this.active) return;
    // Query-only changes may not run the guard again. Keep its access rules
    // while resuming the last completed navigation on the same route.
    const completed = this.router.lastSuccessfulNavigation()?.finalUrl?.toString();
    const { url, roles } = this.active;
    this.remember(
      completed && completed.split(/[?#]/, 1)[0] === url.split(/[?#]/, 1)[0] ? completed : url,
      roles
    );
  }

  private lockTab() {
    const replacement = localStorage.getItem('token');
    const previous = this.token ?? this.lockedToken;
    let preserve = false;
    if (this.owner !== undefined) {
      try {
        // An unverified claim may discard state but never grant access.
        // A replacement stays locked until a server-verified sign-in.
        if (replacement) preserve = jwtDecode<TokenPayload>(replacement).accountId === this.owner;
        else if (previous) preserve = jwtDecode<TokenPayload>(previous).exp * 1000 <= Date.now();
      } catch {
        preserve = false;
      }
    }
    if (preserve) this.rememberActive();
    this.reset(!preserve);
    this.lockedToken = replacement;
    void this.router.navigateByUrl('/login');
  }

  isAuthenticated(): boolean {
    if (!this.userData.token || !this.storageMatches()) return false;
    if (this.userData.exp * 1000 > Date.now()) return true;
    this.interrupt(401);
    return false;
  }

  interrupt(status: 401 | 303 | 403) {
    if (!this.storageMatches()) return;
    if (status === 403) {
      // Keep the credential for a fresh server check, withdraw all authority immediately.
      this.withdraw();
      void this.router.navigateByUrl('/errors/403');
      return;
    }
    this.rememberActive();
    if (status === 303) {
      this.epoch++;
      this.identity.update((user) => ({ ...user, changeRequired: true }));
      void this.router.navigateByUrl('/passwordChange');
    } else {
      if (!this.pending && this.userData.role && !this.userData.changeRequired)
        this.remember(this.router.url, [this.userData.role]);
      this.reset(false);
      void this.router.navigateByUrl('/login');
    }
  }

  get hasCredential() {
    return localStorage.getItem('token') !== null;
  }

  get unsaved() {
    return !!this.savedDraft || [...this.tasks.values()].some((task) => task.dirty);
  }

  logout(forRecovery = false): boolean {
    if (!this.storageMatches()) return true;
    if (this.unsaved && !window.confirm('Sign out and discard your unsaved edits?')) return false;
    if (forRecovery) {
      // Keep only the owner-bound destination when leaving a legacy session.
      this.tasks.clear();
      this.savedDraft = undefined;
    }
    this.reset(!forRecovery);
    return true;
  }

  private forget() {
    storeReturn();
    this.pending = undefined;
    this.tasks.clear();
    this.savedDraft = undefined;
    this.owner = undefined;
  }

  private withdraw() {
    window.clearTimeout(this.timer);
    this.epoch++;
    this.identity.set(new UserData());
    this.active = undefined;
  }

  private reset(discard: boolean) {
    this.withdraw();
    if (discard) this.forget();
    if (this.token && this.token === localStorage.getItem('token'))
      localStorage.removeItem('token');
    this.token = null;
    this.lockedToken = null;
  }

  changePasswordRequired(): Observable<boolean> {
    return of(this.userData.changeRequired);
  }

  changePassword(dto: ChangePasswordDto): Observable<void> {
    // A successful change revokes the credential. Keep in-tab work concealed
    // until the same account signs in again and its permissions are verified.
    return this.http
      .patch<void>(BASE_URL + '/changePassword', dto)
      .pipe(tap(() => this.reset(false)));
  }
}
