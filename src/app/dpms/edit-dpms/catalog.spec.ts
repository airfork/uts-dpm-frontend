import { Catalog } from '../../models/catalog';
import { merge, summarize, validate } from './catalog';

const base: Catalog = {
  revision: 1,
  colors: [{ id: 1, code: '2', name: 'Blue', hex: '#00f', active: true }],
  orphans: [],
  groups: [
    {
      id: 1,
      name: 'A',
      types: [
        { id: 5, name: 'Custom', points: 1, colorId: 1 },
        { id: 4, name: 'Stop', points: -1 },
      ],
    },
    { id: 2, name: 'B', types: [{ id: 6, name: 'Custom', points: 1 }] },
  ],
};

describe('Catalog comparisons', () => {
  it('retains latest changes on the same type and flags conflicts rather than silently replacing saved values', () => {
    const draft = structuredClone(base.groups),
      current = structuredClone(base);
    draft[0].types[0].name = 'Mine';
    draft[0].types[0].points = -3;
    current.groups[0].types[0].points = 0;
    delete current.groups[0].types[0].colorId;
    const { groups, conflicts } = merge(base, draft, current);
    expect(groups[0].types[0]).toEqual({ id: 5, name: 'Mine', points: 0 });
    expect(conflicts.join(' ')).toContain('Custom');
  });
  it('keeps types added by another admin to a group marked for removal', () => {
    const current = structuredClone(base);
    current.groups[0].types.push({ id: 7, name: 'Added', points: 1 });
    const { groups, conflicts } = merge(base, [base.groups[1]], current);
    expect(groups[0].types.some((t) => t.id === 7)).toBeTrue();
    expect(conflicts.length).toBeGreaterThan(0);
  });
  it('preserves IDs and colors when moving to another group while the saved type is renamed', () => {
    const draft = structuredClone(base.groups),
      current = structuredClone(base);
    draft[1].types.push(draft[0].types.shift()!);
    current.groups[0].types[0].name = 'Radio';
    const { groups } = merge(base, draft, current);
    expect(groups[1].types[1]).toEqual({ id: 5, name: 'Radio', colorId: 1, points: 1 });
    expect(summarize(base, draft).losses).toEqual([]);
  });
  it('never invalidates a legacy outlier on an unrelated edit', () => {
    const current = structuredClone(base);
    current.groups[0].types[0].points = 51;
    const draft = structuredClone(current.groups);
    draft[0].name = 'New group';
    expect(validate(current, draft)).toBe('');
    draft[0].types[0].points = 52;
    expect(validate(current, draft)).toContain('whole number');
  });
  it('includes orphan mappings in the review', () => {
    const current = structuredClone(base);
    current.orphans.push({
      code: '3',
      color: 'Green',
      group: 'Lost',
      type: 'Retired',
      groupId: 3,
      typeId: 7,
      points: -6,
    });
    expect(summarize(current, current.groups).losses.join(' ')).toContain('Retired');
  });

  it('keeps every saved child when a concurrent group rename conflicts with group removal', () => {
    const latest = structuredClone(base);
    latest.groups[0].name = 'New name';
    const { groups, conflicts } = merge(base, [base.groups[1]], latest);
    expect(conflicts.length).toBeGreaterThan(0);
    expect(groups).toEqual(latest.groups);
  });
  it('retains a conflicted group but reapplies an explicit move out of it', () => {
    const current = structuredClone(base);
    current.groups[0].types.push({ id: 7, name: 'Added', points: 1 });
    const target = structuredClone(base.groups[1]);
    target.types.push(base.groups[0].types[1]);
    const { groups } = merge(base, [target], current);
    expect(groups[0].types.map((t) => t.id)).toEqual([5, 7]);
    expect(groups[1].types.map((t) => t.id)).toEqual([6, 4]);
  });
});
