export type ReportBasis = 'CREATED' | 'SERVICE';
export type ReportRange = 'LAST_30' | 'THIS_MONTH' | 'LAST_MONTH' | 'CUSTOM' | 'ALL';

export type ReportFilter =
  | { report: 'USERS' }
  | {
      report: 'DPMS';
      basis: ReportBasis;
      range: ReportRange;
      from?: string;
      to?: string;
    };

export interface ReportSample {
  name: string;
  id?: number;
  points?: number;
  service?: string;
  created?: string;
  type?: string;
  status?: string;
  manager?: string;
}

export interface ReportPreview {
  snapshotId: string;
  filter: ReportFilter;
  from?: string;
  to?: string;
  scope: 'ALL' | 'MY_DRIVERS';
  asOf: string;
  expiresAt: string;
  count: number;
  filename: string;
  columns: string[];
  sample: ReportSample[];
}
