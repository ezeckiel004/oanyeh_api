import { AccountRole, AccountStatus } from '@prisma/client';

export interface JwtAccessPayload {
  sub: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
}
