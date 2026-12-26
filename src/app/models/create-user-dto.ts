export default interface CreateUserDto {
  email: string;
  firstname: string;
  lastname: string;
  managerId: number;
  role: string;
  fullTime: boolean;
}
