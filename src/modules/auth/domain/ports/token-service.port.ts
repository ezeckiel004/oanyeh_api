import { AccountRole, AccountStatus } from '../entities/user-account.entity';

export interface AccessTokenClaims {
  sub: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
}

export interface RefreshTokenClaims {
  sub: string;
  jti: string;
  familyId: string;
}

export type RefreshTokenVerificationResult =
  { valid: true; claims: RefreshTokenClaims } | { valid: false; reason: 'EXPIRED' | 'INVALID' };

export interface ITokenServicePort {
  signAccessToken(claims: AccessTokenClaims): Promise<string>;
  signRefreshToken(claims: RefreshTokenClaims): Promise<string>;
  verifyRefreshToken(token: string): Promise<RefreshTokenVerificationResult>;
  hashRefreshToken(token: string): string;
  getAccessTtlSeconds(): number;
  getRefreshTtlSeconds(): number;
}
