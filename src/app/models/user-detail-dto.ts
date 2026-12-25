export default interface UserDetailDto {
  email: string;
  addressRevision?: number;
  firstname: string;
  lastname: string;
  points: number;
  manager: string;
  role: string;
  fullTime: boolean;
}
