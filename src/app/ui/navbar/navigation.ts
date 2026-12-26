import { Roles } from '../../auth/roles.types';

// The same role sets control visible destinations and route guards.
export const access: Record<
  | 'entry'
  | 'review'
  | 'exports'
  | 'admin'
  | 'drivers'
  | 'directory'
  | 'staffHistory'
  | 'transfer'
  | 'balance'
  | 'adminJobs',
  Roles[]
> = {
  entry: ['ADMIN', 'ANALYST', 'MANAGER', 'SUPERVISOR'],
  review: ['ADMIN', 'MANAGER'],
  exports: ['ADMIN', 'ANALYST', 'MANAGER'],
  drivers: ['MANAGER'],
  directory: ['ADMIN', 'MANAGER'],
  staffHistory: ['ADMIN', 'MANAGER'],
  transfer: ['ADMIN'],
  balance: ['ADMIN'],
  adminJobs: ['ADMIN'],
  admin: ['ADMIN'],
};
