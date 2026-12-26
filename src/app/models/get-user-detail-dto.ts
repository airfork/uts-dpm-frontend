import UserDetailDto from './user-detail-dto';

export default interface GetUserDetailDto extends UserDetailDto {
  points: number;
  fullTime: boolean;
  manager: string;
  managerId: number;
  reportCount: number;
  revision: number;
  addressRevision: number;
  accessKind: 'SETUP' | 'RESET';
}

export interface AccessTarget {
  readonly id: string;
  readonly email: string;
  readonly kind: GetUserDetailDto['accessKind'];
}
