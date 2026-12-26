export type BalanceKind = 'ADJUST' | 'FULL_TIME' | 'PART_TIME' | 'REVERSE';

export interface BalanceInput {
  kind: BalanceKind;
  recipientId: number;
  accountRevision: number;
  delta?: number;
  reason?: string;
  eventId?: number;
  eventRevision?: number;
}

export interface BalancePreview {
  name: string;
  before: number;
  delta: number;
  after: number;
  pending: number;
  event?: { id: number; date: string; typeName: string; block: string; points: number };
}

export interface BalanceReceipt {
  requestId: string;
  input: BalanceInput;
  status: 'REGISTERED' | 'APPLIED' | 'REJECTED';
  preview?: BalancePreview;
  rejection?: string;
  resolvedAt?: string;
}

export interface BalanceChange {
  requestId: string;
  actorId: number;
  kind: BalanceKind | 'RESET';
  hidden?: number;
  occurredAt: string;
  before: number;
  delta: number;
  after: number;
  closed: number;
  reason?: string;
  eventId?: number;
}

export interface BalanceState {
  outstanding: BalanceReceipt[];
  changes: BalanceChange[];
}
