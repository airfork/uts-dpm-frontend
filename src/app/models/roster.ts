export interface Person {
  id: number;
  name: string;
  distinguishingLabel?: string;
  points: number | null;
  pending: number;
  role: string;
  managerId: number;
  assignedToMe: boolean;
  fullTime: boolean;
  email?: string;
  revision?: number;
  eligible?: boolean;
}

export interface Roster {
  rows: Person[];
}

export interface StaffEvent {
  revision?: number;
  closure?: { actorId: number; occurredAt: string };
  id: number;
  date: string;
  createdAt: string;
  typeName: string;
  groupName: string;
  points: number | null;
  applied: number | null;
  status: string;
  block: string;
  location: string;
  startTime: string;
  endTime: string;
  notes?: string;
  source?: string;
  authorName?: string;
  authorId?: number;
  reset?: { actorId: number; occurredAt: string };
  suggestion?: number;
  decisions: { actorId: number; decision: string; decidedAt: string; adjustment: number }[];
}

export interface StaffHistory {
  person: Person;
  rows: StaffEvent[];
}

export interface TransferInput {
  sourceId: number;
  sourceRevision: number;
  replacementId: number | null;
  replacementRevision: number | null;
  all: boolean;
  role: string | null;
  rows: { id: number; revision: number; pending: number }[];
}

export interface TransferReceipt {
  requestId: string;
  status: 'REGISTERED' | 'APPLIED' | 'REJECTED';
  input: TransferInput;
  count: number;
  pending: number;
  labels: Record<string, string>;
}
