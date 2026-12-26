import {
  AdminAudience,
  AdminInput,
  AdminJob,
  AdminMessage,
  AdminRow,
} from '../../models/admin-job';

export const audiences: Record<AdminAudience, string> = {
  ALL: 'All users',
  PART_TIME: 'Part-time users',
  FULL_TIME: 'Full-time users',
  INDIVIDUAL: 'Individual',
};
export const statuses: Record<AdminMessage['status'], string> = {
  ACCEPTED: 'Accepted',
  FAILED: 'Failed',
  UNATTEMPTED: 'Unattempted',
  UNCONFIRMED: 'Unconfirmed',
  HELD: 'Held',
};
export const titles = {
  RESET: {
    review: 'Reset part-time balances',
    complete: 'Balances reset',
    confirm: 'Reset part-time balances',
  },
  EMAIL: { review: 'Email balances', complete: 'Email progress', confirm: 'Send balances' },
  DELETE: { review: 'Delete account', complete: 'Account deleted', confirm: 'Delete account' },
};

export const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export type Reference = { requestId: string; input?: AdminInput; registration?: boolean };
export function description(input: AdminInput) {
  if (input.kind === 'RESET') return titles.RESET.review;
  const scope = input.targetId ? 'Account #' + input.targetId : audiences[input.audience!];
  return titles[input.kind].review + ' · ' + scope;
}

export function account(id: number, name?: string) {
  const suffix = 'Account #' + id;
  if (!name) return suffix;
  return name.endsWith('(' + suffix + ')') || name.endsWith(suffix) ? name : name + ' · ' + suffix;
}

export function sameScope(a: AdminInput, b: AdminInput) {
  return a.kind === b.kind && a.audience === b.audience && a.targetId === b.targetId;
}

const positive = (value?: number) => Number.isSafeInteger(value) && value! > 0;
const count = (value: number) => Number.isSafeInteger(value) && value >= 0;
function validInput(input: AdminInput) {
  if (!input) return false;
  const { kind, targetId, replacementId, audience } = input;
  switch (kind) {
    case 'RESET':
      return audience == null && targetId == null && replacementId == null;
    case 'DELETE':
      return (
        audience == null &&
        positive(targetId) &&
        (replacementId == null || (positive(replacementId) && replacementId !== targetId))
      );
    case 'EMAIL':
      return (
        replacementId == null &&
        (audience === 'INDIVIDUAL'
          ? positive(targetId)
          : targetId == null && ['ALL', 'FULL_TIME', 'PART_TIME'].includes(audience ?? ''))
      );
    default:
      return false;
  }
}

export function validSummary(job: AdminJob) {
  return (
    uuid.test(job?.requestId) &&
    validInput(job.input) &&
    typeof job.acknowledged === 'boolean' &&
    Number.isFinite(Date.parse(job.createdAt)) &&
    ['REGISTERED', 'APPLIED', 'REJECTED'].includes(job.status) &&
    !(job.acknowledged && job.status === 'REGISTERED')
  );
}

function validRow(row: AdminRow) {
  return (
    positive(row?.id) &&
    typeof row.name === 'string' &&
    !!row.name.trim() &&
    Number.isSafeInteger(row.points) &&
    [row.hidden, row.recent, row.pending].every(count)
  );
}

// Only a complete, correctly scoped server review can authorize a confirmation.
// Terminal receipts deliberately omit names, addresses and per-account balances.
export function validDetail(job: AdminJob, expected: Reference, owner: number) {
  if (!validSummary(job) || expected.requestId !== job.requestId) return false;
  const { input, impact, messages, status } = job;
  if (
    expected.input &&
    (!sameScope(input, expected.input) || expected.input.replacementId !== input.replacementId)
  )
    return false;
  if (input.kind === 'DELETE' && input.targetId === owner) return false;
  if (status === 'REJECTED') return ['STALE', 'CANCELED', 'NO_CHANGE'].includes(job.reason ?? '');
  if (!impact || !Array.isArray(impact.rows)) return false;
  const {
    total,
    changed,
    zero,
    hidden,
    recent,
    pending,
    deleted,
    surviving,
    rows,
    target,
    replacement,
  } = impact;
  if (![total, changed, zero, hidden, recent, pending, deleted, surviving].every(count))
    return false;
  if (input.kind === 'RESET' && (changed + zero !== total || recent > hidden)) return false;
  if (input.kind === 'EMAIL' && (!total || (input.targetId && total !== 1))) return false;
  if (status === 'APPLIED') {
    if (target || replacement || rows.length) return false;
    if (input.kind !== 'EMAIL') return true;
    return (
      Array.isArray(messages) &&
      messages.length === total &&
      messages.every(
        (m) =>
          uuid.test(m?.reference) &&
          positive(m.attempt) &&
          positive(m.recipientId) &&
          (!input.targetId || m.recipientId === input.targetId) &&
          Object.prototype.hasOwnProperty.call(statuses, m.status)
      ) &&
      new Set(messages.map((m) => m.reference)).size === total &&
      new Set(messages.map((m) => m.recipientId)).size === total
    );
  }
  if (
    rows.length !== total ||
    !rows.every(validRow) ||
    new Set(rows.map((r) => r.id)).size !== total
  )
    return false;
  if (input.targetId && (!target || !validRow(target) || target.id !== input.targetId))
    return false;
  if (input.kind === 'DELETE') {
    return (
      typeof target?.email === 'string' &&
      !!target.email.trim() &&
      !rows.some((row) => row.id === input.targetId) &&
      (total === 0
        ? input.replacementId == null && !replacement
        : !!replacement && validRow(replacement) && replacement.id === input.replacementId)
    );
  }
  return !input.targetId || rows[0].id === input.targetId;
}
