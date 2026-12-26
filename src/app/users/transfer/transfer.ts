import { Person, TransferInput, TransferReceipt } from '../../models/roster';

export interface Draft {
  search: string;
  all: boolean;
  ids: number[];
  role: string;
  replacementId: number | null;
}

export type Ticket = Omit<TransferReceipt, 'status'> & {
  status: TransferReceipt['status'] | 'UNKNOWN';
  missing?: boolean;
};

export function label(person: Person) {
  const name = person.name?.trim() || 'Account #' + person.id;
  return [name, person.distinguishingLabel].filter(Boolean).join(' · ');
}

export function receiptLabel(ticket: Ticket, id: number) {
  return ticket.labels[id]?.trim() || 'Account #' + id;
}

export function bookmark(value: string | null) {
  return value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))
    ? Number(value)
    : -1;
}

export function pending(rows: { pending: number }[]) {
  return rows.reduce((total, row) => total + row.pending, 0);
}

export function prepare(
  source: Person,
  selected: Person[],
  replacement: Person | undefined,
  all: boolean,
  role: string
): Ticket {
  const input: TransferInput = {
    sourceId: source.id,
    sourceRevision: source.revision!,
    replacementId: replacement?.id ?? null,
    replacementRevision: replacement?.revision ?? null,
    all,
    role: role || null,
    rows: selected.map(({ id, revision, pending }) => ({ id, revision: revision!, pending })),
  };
  const names = [source, ...selected];
  if (replacement) names.push(replacement);
  return {
    requestId: crypto.randomUUID(),
    status: 'UNKNOWN',
    input,
    count: selected.length,
    pending: pending(selected),
    labels: Object.fromEntries(names.map((p) => [p.id, label(p)])),
  };
}

// Compare by identity. JSON property order and the server's row ordering may differ.
export function matches(ticket: Ticket, receipt: TransferReceipt) {
  const a = ticket.input;
  const b = receipt?.input;
  const rows = new Map(a.rows.map((row) => [row.id, row]));
  return (
    receipt?.requestId === ticket.requestId &&
    b &&
    a.sourceId === b.sourceId &&
    a.sourceRevision === b.sourceRevision &&
    a.replacementId === b.replacementId &&
    a.replacementRevision === b.replacementRevision &&
    a.all === b.all &&
    a.role === b.role &&
    b.rows?.length === rows.size &&
    b.rows.every((row) => {
      const expected = rows.get(row.id);
      rows.delete(row.id);
      return expected?.revision === row.revision && expected?.pending === row.pending;
    })
  );
}

export function valid(receipt: TransferReceipt) {
  const input = receipt?.input;
  return (
    !!input &&
    Array.isArray(input.rows) &&
    !!receipt.requestId &&
    ['REGISTERED', 'APPLIED', 'REJECTED'].includes(receipt.status) &&
    receipt.count === input.rows.length &&
    receipt.pending === pending(input.rows) &&
    typeof receipt.labels?.[input.sourceId] === 'string' &&
    (input.replacementId === null || typeof receipt.labels[input.replacementId] === 'string') &&
    input.rows.every((row) => typeof receipt.labels[row.id] === 'string')
  );
}
