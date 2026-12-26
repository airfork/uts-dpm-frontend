import { BalanceInput, BalanceKind, BalancePreview, BalanceReceipt } from '../../models/balance';

export interface Draft {
  points: string;
  reason: string;
}

export type Ticket =
  | BalanceReceipt
  | {
      input: BalanceInput;
      requestId: string;
      preview?: BalancePreview;
      status: 'UNKNOWN';
      registration: boolean;
      missing?: boolean;
    };

export const labels: Record<BalanceKind, { title: string; confirm: string; complete: string }> = {
  ADJUST: {
    title: 'Balance adjustment',
    confirm: 'Confirm adjustment',
    complete: 'Adjustment applied',
  },
  FULL_TIME: {
    title: 'Change to full-time',
    confirm: 'Confirm full-time',
    complete: 'Changed to full-time',
  },
  PART_TIME: {
    title: 'Change to part-time',
    confirm: 'Confirm part-time',
    complete: 'Changed to part-time',
  },
  REVERSE: {
    title: 'Reverse approval',
    confirm: 'Confirm reversal',
    complete: 'Approval reversed',
  },
};

const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});
export function dateLabel(value: string) {
  const instant = Date.parse(value);
  return Number.isFinite(instant) ? eastern.format(instant) : 'Unavailable';
}

export function parseDelta(raw: string) {
  const value = raw.trim().replace(/^−/, '-');
  const delta = Number(value);
  return /^[+-]?\d+$/.test(value) && delta !== 0 && Math.abs(delta) <= 65535 ? delta : null;
}

const whole = Number.isSafeInteger;
const balance = (points: number) => whole(points) && points >= -32768 && points <= 32767;

export function valid(receipt: BalanceReceipt, personId: number, expected?: Ticket): boolean {
  const input = receipt?.input;
  if (
    !input ||
    input.recipientId !== personId ||
    !whole(input.accountRevision) ||
    !Object.prototype.hasOwnProperty.call(labels, input.kind) ||
    !receipt.requestId
  )
    return false;
  if (expected) {
    const a = expected.input;
    if (
      receipt.requestId !== expected.requestId ||
      input.kind !== a.kind ||
      input.accountRevision !== a.accountRevision ||
      input.delta !== a.delta ||
      input.reason !== a.reason ||
      input.eventId !== a.eventId ||
      input.eventRevision !== a.eventRevision
    )
      return false;
  }
  if (receipt.status === 'REJECTED') return !!receipt.rejection;
  const preview = receipt.preview;
  if (!['REGISTERED', 'APPLIED'].includes(receipt.status) || !preview) return false;
  const { name, before, delta, after, pending, event } = preview;
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    !balance(before) ||
    !balance(after) ||
    !whole(delta) ||
    before + delta !== after ||
    !whole(pending) ||
    pending < 0
  )
    return false;
  // A lookup can resolve a request but cannot change its frozen review.
  const original = expected?.preview;
  if (
    original &&
    (original.before !== before ||
      original.delta !== delta ||
      original.after !== after ||
      original.name !== name ||
      original.pending !== pending ||
      original.event?.id !== event?.id ||
      original.event?.typeName !== event?.typeName ||
      original.event?.block !== event?.block ||
      original.event?.date !== event?.date ||
      original.event?.points !== event?.points)
  )
    return false;
  switch (input.kind) {
    case 'ADJUST':
      return (
        input.delta === delta &&
        delta !== 0 &&
        typeof input.reason === 'string' &&
        !!input.reason.trim() &&
        input.reason.length <= 240
      );
    case 'FULL_TIME':
      return after === 0;
    case 'PART_TIME':
      return delta === 0;
    case 'REVERSE':
      return (
        !!event &&
        whole(input.eventRevision) &&
        whole(event.id) &&
        event.id === input.eventId &&
        typeof event.date === 'string' &&
        !!event.date &&
        typeof event.typeName === 'string' &&
        typeof event.block === 'string' &&
        balance(event.points) &&
        delta === -event.points
      );
  }
}
