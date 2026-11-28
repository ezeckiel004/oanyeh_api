import { VerificationChannel, VerificationCode } from '../entities/verification-code.entity';

export interface CreateVerificationCodeInput {
  id: string;
  userId: string;
  channel: VerificationChannel;
  target: string;
  codeHash: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface IVerificationCodeRepository {
  findLatestActive(userId: string, channel: VerificationChannel): Promise<VerificationCode | null>;
  countRecentSince(userId: string, channel: VerificationChannel, since: Date): Promise<number>;
  create(input: CreateVerificationCodeInput): Promise<VerificationCode>;
  incrementAttempts(id: string): Promise<number>;
  markConsumed(id: string, consumedAt: Date): Promise<void>;
  consumeAllActive(userId: string, channel: VerificationChannel, consumedAt: Date): Promise<void>;
}
