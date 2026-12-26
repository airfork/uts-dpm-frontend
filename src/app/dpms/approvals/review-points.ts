import { DecisionInput, ReviewRow, ReviewSnapshot } from '../../models/review';

export interface Selection {
  row: ReviewRow;
  decision: DecisionInput['decision'];
  amount: number | null;
  edited: boolean;
}

export function proposed(row: ReviewRow, edit: string | undefined) {
  if (edit === undefined) return row.points;
  if (!/^[+−-]?\d+$/.test(edit)) return null;
  const value = Number(edit.replace('−', '-'));
  return Math.abs(value) <= 50 ? value : null;
}

export function impact(row: ReviewSnapshot, amount: number | null) {
  if (
    row.balance === null ||
    amount === null ||
    !Number.isSafeInteger(row.balance) ||
    !Number.isSafeInteger(amount)
  )
    return null;
  return row.balance + amount;
}

export function signed(value: number | null) {
  if (value == null) return 'Unavailable';
  return value > 0 ? '+' + value : String(value).replace('-', '−');
}

export function unchanged(row: ReviewRow, amount: number | null) {
  return amount === row.points && row.suggestion === amount;
}

export function matches(previous: ReviewRow, current: ReviewRow) {
  return (
    previous.id === current.id &&
    previous.recipientId === current.recipientId &&
    previous.eventRevision === current.eventRevision &&
    previous.accountRevision === current.accountRevision &&
    previous.balance === current.balance &&
    previous.points === current.points &&
    previous.suggestion === current.suggestion &&
    previous.agedOut === current.agedOut
  );
}

export function inputFor({ row, decision, amount }: Selection): DecisionInput {
  return {
    decision,
    eventId: row.id,
    recipientId: row.recipientId,
    eventRevision: row.eventRevision,
    accountRevision: row.accountRevision,
    agedOut: row.agedOut,
    ...(decision === 'APPROVE' && amount !== null && amount !== row.points
      ? { proposedPoints: amount }
      : {}),
  };
}
