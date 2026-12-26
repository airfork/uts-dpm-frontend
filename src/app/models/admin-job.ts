export type AdminAudience = 'ALL' | 'FULL_TIME' | 'PART_TIME' | 'INDIVIDUAL';
export type AdminKind = 'EMAIL' | 'RESET' | 'DELETE';

export interface AdminInput {
  kind: AdminKind;
  audience?: AdminAudience;
  targetId?: number;
  replacementId?: number;
}

export interface AdminRow {
  id: number;
  name: string;
  points: number;
  email?: string;
  hidden: number;
  recent: number;
  pending: number;
}

export interface AdminImpact {
  rows: AdminRow[];
  total: number;
  changed: number;
  zero: number;
  hidden: number;
  recent: number;
  pending: number;
  deleted: number;
  surviving: number;
  target?: AdminRow;
  replacement?: AdminRow;
}

export interface AdminMessage {
  reference: string;
  recipientId: number;
  status: 'UNATTEMPTED' | 'ACCEPTED' | 'FAILED' | 'UNCONFIRMED' | 'HELD';
  attempt: number;
}

export interface AdminJob {
  requestId: string;
  input: AdminInput;
  status: 'REGISTERED' | 'APPLIED' | 'REJECTED';
  createdAt: string;
  resolvedAt?: string;
  reason?: 'STALE' | 'CANCELED' | 'NO_CHANGE';
  impact?: AdminImpact;
  messages?: AdminMessage[];
  acknowledged: boolean;
}
