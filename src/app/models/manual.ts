export interface ManualInput {
  recipientId: number;
  groupId: number;
  groupRevision: number;
  typeId: number;
  typeRevision: number;
  date: string;
  block: string;
  location: string;
  startTime: string;
  endTime: string;
  notes: string;
}

export interface ManualReceipt {
  requestId: string;
  input: ManualInput;
  status: 'REGISTERED' | 'DUPLICATE' | 'APPLIED' | 'REJECTED';
  driver: string;
  distinguishingLabel?: string;
  typeName: string;
  groupName: string;
  suggestion?: number | null;
  eventId?: number;
  reason?: string;
}

export type Submission = Omit<ManualReceipt, 'status'> & {
  status: ManualReceipt['status'] | 'UNCONFIRMED';
  cancelling?: boolean;
};

export function sameShift(a: ManualInput, b: ManualInput) {
  return (
    a.recipientId === b.recipientId &&
    a.typeId === b.typeId &&
    a.date === b.date &&
    a.block.trim().toUpperCase() === b.block.trim().toUpperCase() &&
    a.startTime === b.startTime &&
    a.endTime === b.endTime
  );
}

export function sameInput(a: ManualInput, b: ManualInput) {
  return (Object.keys(a) as (keyof ManualInput)[]).every((key) => a[key] === b[key]);
}
