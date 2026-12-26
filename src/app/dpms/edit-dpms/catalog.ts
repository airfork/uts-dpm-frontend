import { Catalog, CatalogGroup as Group, CatalogType as Type } from '../../models/catalog';
import { SignedPointsPipe } from '../../shared/pipes/signed-points.pipe';

const points = new SignedPointsPipe();
const equalName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const rows = (groups: Group[]) =>
  groups.flatMap((group) => group.types.map((type, index) => ({ type, group, index })));
const byId = (groups: Group[]) => new Map(rows(groups).map((row) => [row.type.id, row]));
const named = (a: Group | Type, b: Group | Type) => a !== b && equalName(a.name, b.name);

export function validAmount(amount: number, previous?: number) {
  return Number.isInteger(amount) && (Math.abs(amount) <= 50 || amount === previous);
}

export const pointsError = 'Enter a whole number from −50 to +50.';
export function validate(base: Catalog, groups: Group[]) {
  if (!groups.length || groups.length > 50) return 'Keep 1 to 50 groups.';
  const before = byId(base.groups);
  const codes = new Set<string>();
  for (const group of groups) {
    if (!group.name.trim() || group.name.length > 500)
      return 'Enter a group name of up to 500 characters.';
    if (groups.some((g) => named(g, group))) return 'A group already uses this name.';
    if (!group.types.length || group.types.length > 100)
      return `Keep 1 to 100 types in ${group.name}.`;
    for (const type of group.types) {
      if (!type.name.trim() || type.name.length > 255)
        return 'Enter a type name of up to 255 characters.';
      if (group.types.some((t) => named(t, type)))
        return `${group.name} already has a type named ${type.name}.`;
      const old = before.get(type.id)?.type;
      if (!validAmount(type.points, old?.points)) return pointsError;
      if (type.colorId !== undefined) {
        const color = base.colors.find((c) => c.id === type.colorId);
        if (!color || ((!color.active || !color.code.trim()) && type.colorId !== old?.colorId))
          return `Choose an active color for ${type.name} in ${group.name}.`;
        if (codes.has(color.code))
          return `${color.name} already has a mapping. Choose one type per color.`;
        codes.add(color.code);
      }
    }
  }
  return '';
}

function describe(type: Type, group: Group, index: number, base: Catalog) {
  const color = base.colors.find((c) => c.id === type.colorId);
  return `${group.name} · ${index + 1}. ${type.name} · ${points.transform(type.points)}${color ? ' · ' + color.name : ''}`;
}

export function summarize(base: Catalog, draft: Group[]) {
  const before = byId(base.groups);
  const after = byId(draft);
  const losses = base.orphans.map(
    (o) => `${o.color} · ${o.group} · ${o.type} · ${points.transform(o.points)} (inactive type)`
  );
  const changes: string[] = [];
  let signs = false;
  let removedTypes = 0,
    removedGroups = 0;
  base.groups.forEach((g, i) => {
    const j = draft.findIndex((d) => d.id === g.id);
    if (j < 0) {
      removedGroups++;
      changes.push('Remove group ' + g.name);
    } else if (g.name !== draft[j].name || i !== j) {
      changes.push(`Group ${i + 1}. ${g.name} → ${j + 1}. ${draft[j].name}`);
    }
  });
  draft.forEach((g, i) => {
    if (!base.groups.some((item) => item.id === g.id))
      changes.push(`Add group ${i + 1}. ${g.name}`);
  });
  for (const { type, group, index } of before.values()) {
    const old = describe(type, group, index, base);
    const next = after.get(type.id);
    if (type.colorId !== undefined && next?.type.colorId !== type.colorId) losses.push(old);
    if (!next) {
      removedTypes++;
      changes.push('Remove ' + old);
    } else if (
      next.type.name !== type.name ||
      next.type.points !== type.points ||
      next.type.colorId !== type.colorId ||
      next.group.id !== group.id ||
      next.index !== index
    ) {
      if (next.type.points * type.points < 0) signs = true;
      changes.push(old + ' → ' + describe(next.type, next.group, next.index, base));
    }
  }
  const items = rows(draft);
  for (const { type, group, index } of items) {
    if (!before.has(type.id)) changes.push('Add ' + describe(type, group, index, base));
  }
  const stopped =
    losses.length > 0 &&
    !items.some((row) =>
      base.colors.some((c) => c.id === row.type.colorId && c.active && c.code.trim())
    );
  return { losses, changes, removedTypes, removedGroups, signs, stopped };
}

// Local negative IDs keep new groups and types distinct while ordering, undoing
// or merging. The server allocates permanent IDs only at the final save.
export function localIds(groups: Group[]): Group[] {
  let next = -1;
  return groups.map((g) => ({
    ...g,
    id: g.id ?? next--,
    types: g.types.map((t) => ({ ...t, id: t.id ?? next-- })),
  }));
}

export function payload(groups: Group[]): Group[] {
  const serverId = <T extends { id?: number }>(item: T) => {
    const copy = { ...item };
    if (copy.id !== undefined && copy.id < 0) delete copy.id;
    return copy;
  };
  return groups.map((g) => ({ ...serverId(g), types: g.types.map(serverId) }));
}

// Reorder only common items. Concurrent insertions stay in their slots.
// Local additions and moved-in types are inserted beside the nearest predecessor.
function reorder<T extends { id?: number }>(
  original: T[],
  desired: T[],
  latest: T[],
  conflict: () => void
) {
  const shared = (item: T) =>
    original.some((x) => x.id === item.id) &&
    desired.some((x) => x.id === item.id) &&
    latest.some((x) => x.id === item.id);
  const order = (items: T[]) =>
    items
      .filter(shared)
      .map((x) => x.id)
      .join(',');
  if (order(desired) !== order(original)) {
    if (order(latest) !== order(original) && order(latest) !== order(desired)) conflict();
    else {
      const ordered = desired.filter(shared).map((item) => latest.find((x) => x.id === item.id)!);
      const positions = latest.map((item, i) => (shared(item) ? i : -1)).filter((i) => i >= 0);
      positions.forEach((i, index) => (latest[i] = ordered[index]));
    }
  }
  for (const [i, item] of desired.entries()) {
    if (original.some((x) => x.id === item.id)) continue;
    const index = latest.findIndex((x) => x.id === item.id);
    if (index < 0) continue;
    const [move] = latest.splice(index, 1);
    const previous = desired
      .slice(0, i)
      .reverse()
      .find((d) => latest.some((x) => x.id === d.id));
    latest.splice(previous ? latest.findIndex((x) => x.id === previous.id) + 1 : 0, 0, move);
  }
}

// A command is JSON. Arrays encode positions, while object key order is
// immaterial and can change on a database or server round trip.
export function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const entries = Object.entries(a);
  return (
    entries.length === Object.keys(b).length &&
    entries.every(
      ([key, value]) =>
        Object.prototype.hasOwnProperty.call(b, key) &&
        sameContent(value, (b as Record<string, unknown>)[key])
    )
  );
}

export function merge(base: Catalog, draft: Group[], latest: Catalog) {
  const groups = structuredClone(latest.groups);
  const before = byId(base.groups),
    mine = byId(draft),
    saved = byId(groups);
  const conflicts: string[] = [];
  const field = <T>(a: T, b: T, c: T, label: string): T => {
    if (a === b || b === c) return c;
    if (a === c) return b;
    conflicts.push(label);
    return c;
  };
  const groupOf = (id?: number) => groups.find((g) => g.id === id);
  for (const group of draft) {
    const old = base.groups.find((g) => g.id === group.id);
    const now = groupOf(group.id);
    if (!old) groups.push({ ...group, types: [] });
    else if (now) now.name = field(old.name, group.name, now.name, 'Group ' + old.name);
    else if (old.name !== group.name) conflicts.push('Removed group ' + old.name);
  }
  // Resolve removal at group scope before interpreting absent children as
  // individual removals. A child moved to a different group remains explicit.
  const keep = new Set<number | undefined>();
  for (const old of base.groups) {
    const current = groupOf(old.id);
    if (current && !draft.some((g) => g.id === old.id) && !sameContent(old, current)) {
      keep.add(old.id);
      conflicts.push('Removal of group ' + old.name);
    }
  }
  for (const [id, old] of before) {
    const wanted = mine.get(id),
      now = saved.get(id);
    const label = old.group.name + ' · ' + old.type.name;
    const changed = (r: typeof old) =>
      old.type.name !== r.type.name ||
      old.type.points !== r.type.points ||
      old.type.colorId !== r.type.colorId ||
      old.group.id !== r.group.id;
    if (!now) {
      if (wanted && changed(wanted)) conflicts.push('Removed type ' + label);
      continue;
    }
    const remove = () => now.group.types.splice(now.group.types.indexOf(now.type), 1);
    if (!wanted) {
      if (keep.has(old.group.id)) continue;
      if (changed(now)) conflicts.push('Removal of ' + label);
      else remove();
      continue;
    }
    const t = now.type;
    t.name = field(old.type.name, wanted.type.name, t.name, label + ' name');
    t.points = field(old.type.points, wanted.type.points, t.points, label + ' points');
    t.colorId = field(old.type.colorId, wanted.type.colorId, t.colorId, label + ' color');
    if (t.colorId === undefined) delete t.colorId;
    const target = groupOf(field(old.group.id, wanted.group.id, now.group.id, label + ' group'));
    if (!target) conflicts.push('Destination of ' + label);
    else if (target !== now.group) {
      remove();
      target.types.push(t);
    }
  }
  for (const [id, row] of mine) {
    if (before.has(id)) continue;
    const group = groupOf(row.group.id);
    if (group) group.types.push({ ...row.type });
    else conflicts.push('Destination of ' + row.type.name);
  }
  for (const old of base.groups) {
    const current = groupOf(old.id);
    if (!current || keep.has(old.id) || draft.some((g) => g.id === old.id)) continue;
    if (current.types.length || current.name !== old.name)
      conflicts.push('Removal of group ' + old.name);
    else groups.splice(groups.indexOf(current), 1);
  }
  reorder(base.groups, draft, groups, () => conflicts.push('Group order'));
  for (const group of draft) {
    const current = groupOf(group.id);
    const original = base.groups.find((g) => g.id === group.id);
    if (current)
      reorder(original?.types ?? [], group.types, current.types, () =>
        conflicts.push(group.name + ' order')
      );
  }
  return { groups, conflicts };
}
