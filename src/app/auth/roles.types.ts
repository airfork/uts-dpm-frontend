export const landings = {
  ADMIN: '/approvals',
  MANAGER: '/approvals',
  SUPERVISOR: '/dpm',
  ANALYST: '/datagen',
  DRIVER: '/',
} as const;
export type Roles = keyof typeof landings;
export const landingFor = (role: Roles) => landings[role];
