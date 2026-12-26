export default interface UserDetailDto {
  email: string;
  addressRevision?: number;
  firstname: string;
  lastname: string;
  points: number;
  revision?: number;
  role: string;
  fullTime: boolean;
}
