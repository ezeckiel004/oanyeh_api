import { VerificationCode as PrismaVerificationCode } from '@prisma/client';
import {
  VerificationChannel,
  VerificationCode,
} from '../../domain/entities/verification-code.entity';
import {
  CreateVerificationCodeInput,
  IVerificationCodeRepository,
} from '../../domain/ports/verification-code.repository.port';
import { PrismaClientLike } from './prisma-user-account.repository';

export class PrismaVerificationCodeRepository implements IVerificationCodeRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findLatestActive(
    userId: string,
    channel: VerificationChannel,
  ): Promise<VerificationCode | null> {
    const record = await this.prisma.verificationCode.findFirst({
      where: {
        userId,
        channel,
        consumedAt: null,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    return record ? this.toDomain(record) : null;
  }

  async countRecentSince(
    userId: string,
    channel: VerificationChannel,
    since: Date,
  ): Promise<number> {
    return this.prisma.verificationCode.count({
      where: {
        userId,
        channel,
        createdAt: { gte: since },
      },
    });
  }

  async create(input: CreateVerificationCodeInput): Promise<VerificationCode> {
    const record = await this.prisma.verificationCode.create({
      data: {
        id: input.id,
        userId: input.userId,
        channel: input.channel,
        target: input.target,
        codeHash: input.codeHash,
        expiresAt: input.expiresAt,
        createdAt: input.createdAt,
      },
    });
    return this.toDomain(record);
  }

  async incrementAttempts(id: string): Promise<number> {
    const updated = await this.prisma.verificationCode.update({
      where: { id },
      data: {
        attempts: { increment: 1 },
      },
    });
    return updated.attempts;
  }

  async markConsumed(id: string, consumedAt: Date): Promise<void> {
    await this.prisma.verificationCode.update({
      where: { id },
      data: { consumedAt },
    });
  }

  async consumeAllActive(
    userId: string,
    channel: VerificationChannel,
    consumedAt: Date,
  ): Promise<void> {
    await this.prisma.verificationCode.updateMany({
      where: {
        userId,
        channel,
        consumedAt: null,
      },
      data: { consumedAt },
    });
  }

  private toDomain(record: PrismaVerificationCode): VerificationCode {
    return VerificationCode.create({
      id: record.id,
      userId: record.userId,
      channel: 'EMAIL',
      target: record.target,
      codeHash: record.codeHash,
      attempts: record.attempts,
      expiresAt: record.expiresAt,
      consumedAt: record.consumedAt,
      createdAt: record.createdAt,
    });
  }
}
