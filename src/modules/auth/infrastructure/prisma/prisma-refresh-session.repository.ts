import { RefreshToken } from '@prisma/client';
import { RefreshSession } from '../../domain/entities/refresh-session.entity';
import {
  CreateRefreshSessionInput,
  IRefreshSessionRepository,
} from '../../domain/ports/refresh-session.repository.port';
import { PrismaClientLike } from './prisma-user-account.repository';

export class PrismaRefreshSessionRepository implements IRefreshSessionRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findByTokenHash(tokenHash: string): Promise<RefreshSession | null> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });
    return record ? this.toDomain(record) : null;
  }

  async create(input: CreateRefreshSessionInput): Promise<RefreshSession> {
    const record = await this.prisma.refreshToken.create({
      data: {
        id: input.id,
        userId: input.userId,
        tokenFamilyId: input.tokenFamilyId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        createdAt: input.createdAt,
      },
    });
    return this.toDomain(record);
  }

  async markReplacedIfActive(
    sessionId: string,
    replacedById: string,
    revokedAt: Date,
  ): Promise<boolean> {
    const result = await this.prisma.refreshToken.updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
        replacedById: null,
      },
      data: {
        revokedAt,
        replacedById,
      },
    });
    return result.count === 1;
  }

  async revokeFamily(tokenFamilyId: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        tokenFamilyId,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });
  }

  async revokeAllForUser(userId: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });
  }

  private toDomain(record: RefreshToken): RefreshSession {
    return RefreshSession.create({
      id: record.id,
      userId: record.userId,
      tokenFamilyId: record.tokenFamilyId,
      tokenHash: record.tokenHash,
      expiresAt: record.expiresAt,
      revokedAt: record.revokedAt,
      replacedById: record.replacedById,
      createdAt: record.createdAt,
    });
  }
}
