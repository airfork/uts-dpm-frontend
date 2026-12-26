import { Batch, BatchInput, BatchMapping, BatchPerson, BatchRow } from '../../models/autogen';
import UsernameDto from '../../models/username-dto';
import { signed } from '../approvals/review-points';

export interface Review extends BatchInput {
  verify: string[];
}

export function identity(person?: BatchPerson) {
  return person ? [person.name, person.label].filter(Boolean).join(' · ') : '';
}

function mapping(m: BatchMapping) {
  return m.color + ' · ' + m.group + ' / ' + m.type + ' (' + signed(m.points) + ')';
}

function driver(row: BatchRow) {
  return row.sourceName + ' #' + row.employeeId;
}

function assigned(person?: BatchPerson) {
  return person ? identity(person) + ' (#' + person.id + ')' : 'No match';
}

function diff(name: string, a: string, b: string) {
  return a === b ? '' : name + ' ' + (a || '—') + ' → ' + (b || '—');
}

function describe(row: BatchRow) {
  return (
    row.block +
    ' · ' +
    row.start +
    '–' +
    row.end +
    ' · ' +
    driver(row) +
    ' · ' +
    mapping(row.mapping)
  );
}

function changes(a: BatchRow, b: BatchRow) {
  const values = [
    diff('Assignment', driver(a), driver(b)),
    diff('Match', assigned(a.person), assigned(b.person)),
    diff('Block', a.block, b.block),
    diff('Start date', a.startDate, b.startDate),
    diff('Start', a.start, b.start),
    diff('End date', a.endDate, b.endDate),
    diff('End', a.end, b.end),
    diff('Location', a.location, b.location),
    diff('Description', a.description, b.description),
    diff('Notes', a.notes, b.notes),
    diff('Mapping', mapping(a.mapping), mapping(b.mapping)),
    diff(
      'Suggestions',
      a.suggestions.map(assigned).join(', '),
      b.suggestions.map(assigned).join(', ')
    ),
    diff('Issues', a.issues.join(', '), b.issues.join(', ')),
  ];
  return values.filter(Boolean);
}

// Name suggestions are authoritative only for the account labels returned by
// this preview. Recheck an explicit directory selection against a fresh roster.
export function needsRoster(previous?: Review) {
  return previous?.choices.some(
    ({ employeeId, person }) =>
      !previous.batch.rows
        .find((r) => r.employeeId === employeeId)
        ?.suggestions.some(
          (p) => p.id === person.id && p.name === person.name && p.label === person.label
        )
  );
}

export function compare(
  previous: Review | undefined,
  batch: Batch,
  admin: boolean,
  roster: UsernameDto[] = []
) {
  const byShift = new Map<string, string[]>();
  const summary: string[] = [];
  const removed: string[] = [];
  const review: Review = { batch, choices: [], verify: [] };
  if (!previous || batch.state !== 'PREVIEW') return { review, summary, byShift, removed };
  const old = previous.batch;
  if (old.day !== batch.day || old.company !== batch.company) {
    summary.push('Source or service day changed. Review every match again.');
    return { review, summary, byShift, removed };
  }
  const verify = new Set(previous.verify);
  const prior = new Map(old.rows.map((row) => [row.shiftId, row]));
  const current = new Map(batch.rows.map((row) => [row.employeeId, row]));
  const reset = new Set<string>();
  for (const row of batch.rows) {
    const before = prior.get(row.shiftId);
    prior.delete(row.shiftId);
    const details = before ? changes(before, row) : ['Added shift ' + row.shiftId];
    if (details.length) byShift.set(row.shiftId, details);
    // An employee already linked elsewhere in the batch must still be checked
    // if the source reassigned this particular shift to them.
    if (before && (before.employeeId !== row.employeeId || before.person?.id !== row.person?.id)) {
      verify.add(row.employeeId);
      reset.add(row.employeeId);
    }
    if (
      before &&
      (before.sourceName !== row.sourceName ||
        before.suggestions.map(assigned).join() !== row.suggestions.map(assigned).join())
    ) {
      reset.add(row.employeeId);
    }
  }
  for (const row of prior.values()) removed.push(describe(row));
  const mappings = new Map(batch.mappings.map((m) => [m.code, m]));
  for (const before of old.mappings) {
    const now = mappings.get(before.code);
    mappings.delete(before.code);
    if (!now) summary.push('Removed mapping · ' + mapping(before));
    else if (
      before.typeId !== now.typeId ||
      before.groupId !== now.groupId ||
      mapping(before) !== mapping(now)
    )
      summary.push('Mapping ' + mapping(before) + ' → ' + mapping(now));
  }
  for (const added of mappings.values()) summary.push('Added mapping · ' + mapping(added));
  const counts = ['unpublished', 'nonBlock', 'unmapped'] as const;
  for (const key of counts) {
    if (old.excluded[key] !== batch.excluded[key])
      summary.push(
        'Excluded ' +
          (key === 'nonBlock' ? 'non-block' : key) +
          ' ' +
          old.excluded[key] +
          ' → ' +
          batch.excluded[key]
      );
  }
  if (old.revision !== batch.revision)
    summary.push('DPM types updated. Check the current suggestions.');
  if (!removed.length && !summary.length && !byShift.size && old.fingerprint !== batch.fingerprint)
    summary.push('Source data changed. Review the latest shifts.');
  for (const choice of previous.choices) {
    const { employeeId, person } = choice;
    const row = current.get(employeeId);
    if (!row) continue;
    const suggested = row.suggestions.some(
      (p) => p.id === person.id && p.name === person.name && p.label === person.label
    );
    const available = roster.some(
      (p) => p.id === person.id && p.name === person.name && p.distinguishingLabel === person.label
    );
    if (
      reset.has(employeeId) ||
      (!suggested && !available) ||
      (row.person && (!admin || row.person.id === person.id))
    ) {
      verify.add(employeeId);
      summary.push('Check the account for ' + driver(row) + ' again.');
    } else review.choices.push(choice);
  }
  review.verify = [...verify].filter((id) => current.has(id));
  return { review, summary, byShift, removed };
}

export function rowsFor(review: Review, byShift: Map<string, string[]>) {
  const choices = new Map(review.choices.map((c) => [c.employeeId, c.person]));
  const unresolved = new Set(review.verify);
  return review.batch.rows.map((row, index) => {
    const person = choices.get(row.employeeId) ?? row.person;
    const amount = row.mapping.points;
    const invalid = !Number.isInteger(amount) || amount < -50 || amount > 50;
    const needsMatch = !person || unresolved.has(row.employeeId);
    const issues = invalid ? [...row.issues, 'Check the suggestion with an admin.'] : row.issues;
    return { row, index, person, needsMatch, issues, changes: byShift.get(row.shiftId) ?? [] };
  });
}

export type ReviewedRow = ReturnType<typeof rowsFor>[number];
