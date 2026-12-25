export interface ReviewSnapshot {
  driver: string;
  distinguishingLabel?: string | null;
  typeName: string;
  date: string;
  block: string;
  points: number | null;
  suggestion?: number | null;
  balance: number | null;
}

export interface ReviewRow extends ReviewSnapshot {
  id: number;
  recipientId: number;
  groupName: string;
  source?: string | null;
  authorName?: string | null;
  startTime: string;
  endTime: string;
  location: string;
  notes?: string | null;
  createdAt: string;
  eventRevision: number;
  accountRevision: number;
  assignedToMe: boolean;
  agedOut: boolean;
}

export interface ReviewQueue {
  now: string;
  rows: ReviewRow[];
}

export interface DecisionInput {
  eventId: number;
  recipientId: number;
  eventRevision: number;
  accountRevision: number;
  agedOut: boolean;
  decision: 'APPROVE' | 'DENY';
  proposedPoints?: number;
}

export interface DecisionReceipt {
  requestId: string;
  action: DecisionInput;
  status: 'REGISTERED' | 'APPLIED' | 'REJECTED';
  snapshot?: ReviewSnapshot | null;
  balanceAfter?: number | null;
  reason?: string | null;
  resolvedAt?: string | null;
  outcome?: 'APPROVED' | 'DENIED' | 'CLOSED' | 'REVERSED' | null;
  finalPoints?: number | null;
}
