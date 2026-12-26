export default interface TokenPayload {
  sub: string;
  accountId: number;
  iat: number;
  exp: number;
  role: string;
}
