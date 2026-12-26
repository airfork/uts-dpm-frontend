export interface BatchPerson {
  id: number;
  name: string;
  label?: string;
}
export interface Choice {
  employeeId: string;
  person: BatchPerson;
}
export interface BatchMapping {
  code: string;
  color: string;
  typeId: number;
  groupId: number;
  group: string;
  type: string;
  points: number;
}
export interface BatchRow {
  shiftId: string;
  employeeId: string;
  sourceName: string;
  startDate: string;
  endDate: string;
  description: string;
  block: string;
  start: string;
  end: string;
  location: string;
  notes: string;
  mapping: BatchMapping;
  issues: string[];
  person?: BatchPerson;
  suggestions: BatchPerson[];
}
export interface Batch {
  day: string;
  state: 'PREVIEW' | 'COMPLETE' | 'LEGACY';
  submittedAt?: string;
  company: string;
  revision: number;
  fingerprint: string;
  rows: BatchRow[];
  excluded: { unpublished: number; nonBlock: number; unmapped: number };
  issues: string[];
  mappings: BatchMapping[];
}
export interface BatchInput {
  batch: Batch;
  choices: Choice[];
}
export interface Submission {
  requestId: string;
  input: BatchInput;
}
export interface BatchCommand extends Submission {
  status: 'REGISTERED' | 'REJECTED' | 'APPLIED';
  reason?: 'STALE' | 'DAY_CHANGED' | 'COMPLETE' | 'CANCELED' | 'INVALID';
  resolvedAt?: string;
  result?: Batch;
}
