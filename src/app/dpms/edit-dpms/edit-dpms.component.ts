import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import {
  Catalog,
  CatalogCommand,
  CatalogGroup as Group,
  CatalogInput,
  Color,
} from '../../models/catalog';
import { AuthService } from '../../services/auth.service';
import { DpmService } from '../../services/dpm.service';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';
import {
  localIds,
  merge,
  payload,
  pointsError,
  sameContent,
  summarize,
  validAmount,
  validate,
} from './catalog';

interface Editor {
  source: number;
  type?: number;
  destination: number;
  position: number;
  name: string;
  points: string;
  colorId?: number;
}
interface Ticket {
  requestId: string;
  input: CatalogInput;
  status: 'REGISTERED' | 'UNKNOWN';
  registration?: boolean;
  missing?: boolean;
}
interface Draft {
  // A separately opened registration may belong to another tab.
  requestId?: string;
  base: Catalog;
  groups: Group[];
  undo: Group[][];
  editor?: Editor;
}
interface Task {
  draft?: Draft;
  pending?: Ticket;
}
type Action = 'register' | 'retry' | 'execute' | 'check' | 'cancel';

@Component({
  selector: 'app-edit-dpms',
  templateUrl: './edit-dpms.component.html',
  styleUrl: './edit-dpms.component.css',
  imports: [SignedPointsPipe],
  host: {
    '(keydown)': 'guardRepeat($event)',
    '(document:visibilitychange)': 'resume()',
    '(window:pageshow)': '$event.persisted && resume()',
  },
})
export class EditDpmsComponent {
  private readonly api = inject(DpmService);
  private readonly auth = inject(AuthService);
  private readonly owner = this.auth.userData.accountId;
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly saved = this.auth.taskState<Task>('catalog');
  private scope = 0;
  private accountLost = signal(false);
  protected readonly authorized = computed(
    () =>
      !this.accountLost() &&
      this.auth.userData.accountId === this.owner &&
      this.auth.userData.role === 'ADMIN' &&
      !this.auth.userData.changeRequired
  );
  protected readonly draft = signal<Draft | undefined>(this.saved?.draft);
  protected readonly pending = signal<Ticket | undefined>(this.saved?.pending);
  protected readonly current = signal<Catalog | undefined>(undefined);
  protected readonly failed = signal(false);
  protected readonly busy = signal('');
  protected readonly notice = signal(this.saved?.draft ? 'Restored your DPM type edits.' : '');
  protected readonly error = signal('');
  protected readonly field = signal('');
  protected readonly reviewing = signal(false);
  protected readonly discarding = signal(false);
  protected readonly signConfirmed = signal(false);
  protected readonly accepted = signal(false);
  protected readonly outdatedReview = computed(() => {
    const ticket = this.pending(),
      current = this.current();
    return (
      ticket?.status === 'REGISTERED' && !!current && ticket.input.revision !== current.revision
    );
  });
  protected readonly latest = computed(() => {
    const d = this.draft(),
      latest = this.current();
    if (!d || !latest || d.base.revision === latest.revision) return;
    return { latest, saved: summarize(d.base, latest.groups), ...merge(d.base, d.groups, latest) };
  });
  protected readonly overview = computed(() => {
    const d = this.draft(),
      input = this.pending()?.input;
    if (input) return summarize(input.base, localIds(input.groups));
    return d ? summarize(d.base, d.groups) : undefined;
  });
  protected readonly ready = computed(() => {
    const d = this.draft();
    return (
      d && this.overview() && (this.overview()!.changes.length > 0 || d.base.orphans.length > 0)
    );
  });
  constructor() {
    this.load();
  }

  protected guardRepeat(event: KeyboardEvent) {
    if (
      event.repeat &&
      (event.key === 'Enter' || event.key === ' ') &&
      event.target instanceof HTMLButtonElement
    )
      event.preventDefault();
  }
  protected resume() {
    this.resetReview();
    if (!document.hidden && !this.busy() && this.authorized()) this.load();
  }
  private resetReview() {
    this.scope++;
    this.reviewing.set(false);
    this.discarding.set(false);
    this.signConfirmed.set(false);
    this.accepted.set(false);
  }
  private focus(selector = 'h2') {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
  private remember() {
    const draft = this.draft(),
      pending = this.pending();
    const dirty = !!(draft?.editor || draft?.undo.length);
    this.auth.rememberTask(
      'catalog',
      this.owner,
      { draft: dirty ? draft : undefined, pending },
      dirty && (!pending || pending.requestId !== draft?.requestId)
    );
  }
  private lost(status: number) {
    if (![401, 403, 303].includes(status)) return false;
    this.accountLost.set(true);
    return true;
  }
  protected load() {
    if (this.busy() || !this.authorized()) return;
    this.resetReview();
    this.failed.set(false);
    this.busy.set('Checking DPM types…');
    forkJoin({ catalog: this.api.catalog(), requests: this.api.catalogRequests() })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ({ catalog, requests }) => {
          if (!this.authorized()) return;
          this.busy.set('');
          if (
            !Array.isArray(catalog?.groups) ||
            !Array.isArray(catalog.colors) ||
            !Array.isArray(catalog.orphans) ||
            !Array.isArray(requests)
          ) {
            this.failed.set(true);
            return;
          }
          this.current.set(catalog);
          const prior = this.pending();
          const found = requests.find((r) => r.requestId === prior?.requestId);
          if (prior && (!found || !sameContent(found.input, prior.input)))
            return this.send(prior, 'check');
          const receipt = found ?? requests.find((r) => r.status === 'REGISTERED') ?? requests[0];
          if (receipt) {
            this.receive(receipt, catalog);
          } else if (!this.draft()?.editor && !this.draft()?.undo.length) this.replace(catalog);
          this.remember();
        },
        error: (e) => {
          this.busy.set('');
          if (!this.lost(e.status)) this.failed.set(true);
        },
      });
  }

  private replace(base: Catalog, groups = base.groups) {
    this.draft.set({ base, groups, undo: groups === base.groups ? [] : [base.groups] });
    this.remember();
  }
  private reset() {
    this.resetReview();
    this.field.set('');
    this.error.set('');
    this.notice.set('');
  }
  protected discard() {
    if (!this.discarding()) {
      this.discarding.set(true);
      this.focus('#discard-title');
      return;
    }
    this.reset();
    this.replace(this.current()!);
    this.notice.set('Changes discarded.');
    this.focus('h1');
  }
  protected undo() {
    const d = this.draft()!;
    if (!d.undo.length) return;
    this.reset();
    this.draft.set({ ...d, groups: d.undo[d.undo.length - 1], undo: d.undo.slice(0, -1) });
    this.remember();
    this.notice.set('Last change undone.');
    this.focus('h1');
  }
  protected open(source: number, index?: number) {
    this.reset();
    const d = this.draft()!,
      group = d.groups[source],
      type = index !== undefined ? group.types[index] : undefined;
    const isGroup = index === undefined;
    const item = isGroup ? group : type;
    const editor = {
      source,
      type: index,
      destination: source,
      position: (index ?? source) + 1,
      name: item?.name ?? '',
      points: type?.points.toString() ?? '',
      colorId: type?.colorId,
    };
    this.draft.set({ ...d, editor });
    this.remember();
    this.focus('#name');
  }
  // Native inputs may emit several events before Angular renders again.
  // Merge with the current draft rather than a template's previous editor.
  protected update(change: Partial<Editor>) {
    const draft = this.draft();
    if (!draft?.editor) return;
    this.error.set('');
    this.field.set('');
    this.draft.set({ ...draft, editor: { ...draft.editor, ...change } });
    this.remember();
  }
  protected destination(destination: number) {
    const ed = this.draft()?.editor;
    if (!ed) return;
    this.update({ destination, position: this.positions({ ...ed, destination }).length });
  }
  protected positions(ed: Editor) {
    const groups = this.draft()!.groups;
    const existing =
      ed.type === undefined
        ? !!groups[ed.source]
        : ed.source === ed.destination && !!groups[ed.source].types[ed.type];
    const length =
      (ed.type === undefined ? groups.length : groups[ed.destination].types.length) +
      (existing ? 0 : 1);
    return Array.from({ length }, (_, i) => i + 1);
  }
  protected color(id?: number) {
    return this.draft()?.base.colors.find((c) => c.id === id);
  }
  protected occupied(ed: Editor, color: Color) {
    return this.draft()!.groups.some((g, i) =>
      g.types.some(
        (t, j) => (ed.source !== i || ed.type !== j) && this.color(t.colorId)?.code === color.code
      )
    );
  }
  private problem(field: string, message: string) {
    this.error.set(message);
    this.field.set(field);
    this.focus('#' + field);
  }
  protected cancel(ed: Editor) {
    this.reset();
    this.draft.set({ ...this.draft()!, editor: undefined });
    this.remember();
    this.focus(
      ed.source === this.draft()!.groups.length
        ? '#add-group'
        : '#row-' + ed.source + '-' + (ed.type ?? 'group')
    );
  }
  protected stage(remove = false) {
    const d = this.draft();
    if (!d?.editor) return;
    const ed = d.editor;
    const groups = structuredClone(d.groups);
    const source = groups[ed.source];
    const name = ed.name.trim();
    const isGroup = ed.type === undefined;
    const max = isGroup ? 500 : 255;
    if (!remove && (!name || name.length > max))
      return this.problem('name', `Enter a name of up to ${max} characters.`);
    const duplicate = (item: { name: string }) =>
      item.name.trim().toLowerCase() === name.toLowerCase();
    const nextId = () =>
      Math.min(0, ...groups.flatMap((g) => [g.id!, ...g.types.map((t) => t.id!)])) - 1;
    if (ed.type === undefined) {
      if (source) groups.splice(ed.source, 1);
      if (!remove) {
        if (groups.some(duplicate)) return this.problem('name', 'A group already uses this name.');
        groups.splice(ed.position - 1, 0, { ...(source ?? { id: nextId(), types: [] }), name });
      }
    } else {
      const [existing] = source.types.splice(ed.type, 1);
      if (!remove) {
        const dest = groups[ed.destination];
        if (dest.types.some(duplicate))
          return this.problem('name', 'This group already has a type with this name.');
        const points = Number(ed.points);
        const old = d.base.groups.flatMap((g) => g.types).find((t) => t.id === existing?.id);
        if (!/^[+-]?\d+$/.test(ed.points.trim()) || !validAmount(points, old?.points))
          return this.problem('points', pointsError);
        const color = this.color(ed.colorId);
        if (
          ed.colorId !== undefined &&
          (!color ||
            ((!color.active || !color.code.trim()) && ed.colorId !== old?.colorId) ||
            this.occupied(ed, color))
        )
          return this.problem('color', 'Choose an available color.');
        dest.types.splice(ed.position - 1, 0, {
          id: existing?.id ?? nextId(),
          name,
          points,
          ...(color ? { colorId: color.id } : {}),
        });
      }
    }
    this.reset();
    this.draft.set({ base: d.base, groups, undo: [...d.undo, d.groups] });
    this.remember();
    this.notice.set(remove ? 'Removal staged. You can undo it before saving.' : 'Change staged.');
    this.focus(this.latest() ? 'h2' : '#staged');
  }

  protected reapply() {
    const comparison = this.latest()!;
    if (comparison.conflicts.length && !this.accepted()) return;
    this.reset();
    this.replace(comparison.latest, comparison.groups);
    this.notice.set('Reapplied compatible changes. Review before saving.');
    this.focus('h1');
  }
  protected focusReview() {
    this.focus('h2');
  }
  protected review() {
    this.reset();
    const d = this.draft()!;
    const error = validate(d.base, d.groups);
    if (error) {
      this.error.set(error);
      this.focus('[role="alert"]');
      return;
    }
    this.reviewing.set(true);
    this.focus('h2');
  }
  protected back() {
    this.reset();
    this.focus(this.pending() || this.latest() ? 'h2' : this.ready() ? '#review' : 'h1');
  }
  protected save() {
    const d = this.draft()!;
    if (
      this.busy() ||
      !this.authorized() ||
      !this.reviewing() ||
      this.latest() ||
      this.pending() ||
      !this.ready() ||
      (this.overview()?.signs && !this.signConfirmed())
    )
      return;
    const requestId = crypto.randomUUID();
    this.draft.set({ ...d, requestId });
    this.send(
      {
        requestId,
        input: { revision: d.base.revision, base: d.base, groups: payload(d.groups) },
        status: 'UNKNOWN',
        registration: true,
      },
      'register'
    );
  }

  protected send(ticket: Ticket, action: Action) {
    if (!this.authorized() || this.busy()) return;
    const { requestId, input } = ticket;
    if (
      action === 'execute' &&
      (ticket.status !== 'REGISTERED' ||
        this.outdatedReview() ||
        !this.reviewing() ||
        (this.overview()?.signs && !this.signConfirmed()))
    )
      return;
    const scope = this.scope;
    this.busy.set(
      action === 'check'
        ? 'Checking status…'
        : action === 'cancel'
          ? 'Canceling save…'
          : 'Saving DPM types…'
    );
    this.error.set('');
    this.pending.set(ticket);
    this.remember();
    const registering = action === 'register' || action === 'retry';
    const request = registering
      ? this.api.registerCatalog(requestId, input)
      : action === 'check'
        ? this.api.checkCatalog(requestId)
        : this.api.resolveCatalog(requestId, action);
    const uncertain = (missing = false) => {
      this.resetReview();
      this.pending.set({ ...ticket, status: 'UNKNOWN', missing });
      this.remember();
      this.focus('h2');
    };
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (receipt) => {
        this.busy.set('');
        if (!this.authorized()) return;
        if (
          receipt?.requestId !== requestId ||
          !sameContent(receipt.input, input) ||
          !['REGISTERED', 'APPLIED', 'REJECTED'].includes(receipt.status) ||
          (receipt.status === 'APPLIED' && !receipt.result)
        )
          return uncertain();
        if (action === 'register' && scope === this.scope && receipt.status === 'REGISTERED') {
          this.send({ requestId, input, status: 'REGISTERED' }, 'execute');
        } else this.receive(receipt);
      },
      error: (e) => {
        this.busy.set('');
        if (this.lost(e.status)) return;
        if (registering && [400, 409, 412].includes(e.status)) {
          this.resetReview();
          this.pending.set(undefined);
          this.remember();
          if (e.status === 400) {
            this.error.set('Check the names, points and mappings. Nothing was saved.');
            this.focus('[role="alert"]');
          } else this.load();
        } else uncertain(action === 'check' && e.status === 404);
      },
    });
  }

  private receive(receipt: CatalogCommand, current?: Catalog) {
    this.resetReview();
    if (receipt.status === 'REGISTERED') {
      this.pending.set({
        requestId: receipt.requestId,
        input: receipt.input,
        status: 'REGISTERED',
      });
      this.remember();
      this.focus('h2');
      return;
    }
    const d = this.draft();
    const ownDraft = d?.requestId === receipt.requestId;
    this.pending.set(undefined);
    const useReceipt = ownDraft || (!d?.editor && !d?.undo.length);
    if (receipt.status === 'APPLIED' && receipt.result) {
      const latest =
        current && current.revision > receipt.result.revision ? current : receipt.result;
      this.current.set(latest);
      if (useReceipt) this.replace(latest);
      this.notice.set('DPM types saved. Reference ' + receipt.requestId);
    } else {
      if (useReceipt && !d?.undo.length)
        this.replace(receipt.input.base, localIds(receipt.input.groups));
      this.notice.set(
        receipt.reason === 'CANCELED'
          ? 'Save canceled. Your changes are still staged.'
          : 'Changes were not saved. Check the latest DPM types.'
      );
    }
    this.remember();
    this.focus('h1');
    this.api
      .resolveCatalog(receipt.requestId, 'ack')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        error: () => {
          /* Still listed at the next visit. */
        },
      });
    if (!current && receipt.reason === 'STALE') this.load();
  }
}
