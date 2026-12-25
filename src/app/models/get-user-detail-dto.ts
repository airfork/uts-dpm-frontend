import UserDetailDto from './user-detail-dto';

export default interface GetUserDetailDto extends UserDetailDto {
  managers: string[];
  addressRevision: number;
  accessKind: 'SETUP' | 'RESET';
}

export interface AccessTarget {
  readonly id: string;
  readonly email: string;
  readonly kind: GetUserDetailDto['accessKind'];
}
