export interface PersonalBalance {
  points: number | null;
  managerName?: string | null;
  managerEmail?: string | null;
}

export interface HistoryRow {
  id: number;
  typeName: string;
  groupName: string;
  points: number | null;
  date: string;
  createdAt: string;
  block: string;
  location: string;
  startTime: string;
  endTime: string;
  notes?: string | null;
  source?: string | null;
  authorName?: string | null;
}

export interface PersonalHistory {
  cutoff: string;
  rows: HistoryRow[];
}
