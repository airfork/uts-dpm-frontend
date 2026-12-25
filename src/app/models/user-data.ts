import { Roles } from '../auth/roles.types';

export interface Session {
  accountId: number;
  username: string;
  name: string;
  role: Roles;
  changeRequired: boolean;
}

export default class UserData {
  token = '';
  exp = 0;
  role: Roles | '' = '';
  username = '';
  name = '';
  accountId = 0;
  changeRequired = false;
}
