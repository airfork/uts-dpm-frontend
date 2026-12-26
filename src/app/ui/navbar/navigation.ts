import { Roles } from '../../auth/roles.types';

const staff: Roles[] = ['ADMIN', 'ANALYST', 'MANAGER', 'SUPERVISOR'];

// The same role sets control visible destinations and route guards.
export const access: Record<
  | 'entry'
  | 'catalog'
  | 'autogen'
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
  entry: staff,
  catalog: ['ADMIN'],
  autogen: staff,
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
