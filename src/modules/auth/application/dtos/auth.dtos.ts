import { AccountRole, AccountStatus, VerificationChannel } from '../../domain/entities';

export interface RegisterInput {
  readonly email: string;
  readonly phoneE164?: string | null;
  readonly password: string;
  readonly birthDate: string;
  readonly acceptedTermsVersion: string;
  readonly acceptedPrivacyVersion: string;
}

export interface RegisterOutput {
  readonly userId: string;
  readonly status: AccountStatus;
  readonly verificationChannel: VerificationChannel;
  readonly verificationExpiresAt: string;
}

export interface VerifyContactInput {
  readonly email: string;
  readonly channel: VerificationChannel;
  readonly code: string;
}

export interface ResendVerificationInput {
  readonly email: string;
  readonly channel: VerificationChannel;
}

export interface LoginInput {
  readonly email: string;
  readonly password: string;
}

export interface RefreshSessionInput {
  readonly refreshToken: string;
}

export interface LogoutInput {
  readonly userId: string;
  readonly refreshToken: string;
}

export interface LogoutAllInput {
  readonly userId: string;
}

export interface GetMeInput {
  readonly userId: string;
}

export interface AuthUserOutput {
  readonly id: string;
  readonly email: string;
  readonly role: AccountRole;
  readonly status: AccountStatus;
  readonly emailVerified: boolean;
  readonly phoneVerified: boolean;
  readonly hasCompletedProfile: boolean;
  readonly createdAt: string;
}

export interface AuthTokensOutput {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly expiresInSeconds: number;
  readonly user: AuthUserOutput;
}
