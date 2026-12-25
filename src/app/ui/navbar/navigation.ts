import { Roles } from '../../auth/roles.types';

// The same role sets control visible destinations and route guards.
export const access: Record<'entry' | 'review' | 'exports' | 'admin', Roles[]> = {
  entry: ['ADMIN', 'ANALYST', 'MANAGER', 'SUPERVISOR'],
  review: ['ADMIN', 'MANAGER'],
  exports: ['ADMIN', 'ANALYST', 'MANAGER'],
  admin: ['ADMIN'],
};
