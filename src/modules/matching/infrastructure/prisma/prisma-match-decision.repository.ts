import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { MatchDecisionRecord } from '../../domain/entities/matching-types';
import {
  CreateMatchDecisionData,
  IMatchDecisionRepository,
} from '../../domain/ports/match-decision.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaMatchDecisionRepository implements IMatchDecisionRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findDecision(fromUserId: string, toUserId: string): Promise<MatchDecisionRecord | null> {
    const row = await this.prisma.matchDecision.findUnique({
      where: {
        fromUserId_toUserId: {
          fromUserId,
          toUserId,
        },
      },
    });

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      fromUserId: row.fromUserId,
      toUserId: row.toUserId,
      decision: row.decision,
      mode: row.mode,
      decidedAt: row.decidedAt,
    };
  }

  async findDecidedTargetIds(fromUserId: string): Promise<string[]> {
    const rows = await this.prisma.matchDecision.findMany({
      where: { fromUserId },
      select: { toUserId: true },
    });

    return rows.map((r) => r.toUserId);
  }

  async findIncomingInterestedDecisions(toUserId: string): Promise<MatchDecisionRecord[]> {
    const rows = await this.prisma.matchDecision.findMany({
      where: {
        toUserId,
        decision: 'INTERESTED',
      },
      orderBy: {
        decidedAt: 'desc',
      },
    });

    return rows.map((row) => ({
      id: row.id,
      fromUserId: row.fromUserId,
      toUserId: row.toUserId,
      decision: row.decision,
      mode: row.mode,
      decidedAt: row.decidedAt,
    }));
  }

  async countDecisionsInRange(
    fromUserId: string,
    startInclusive: Date,
    endExclusive: Date,
  ): Promise<number> {
    return this.prisma.matchDecision.count({
      where: {
        fromUserId,
        decidedAt: {
          gte: startInclusive,
          lt: endExclusive,
        },
      },
    });
  }

  async createDecision(data: CreateMatchDecisionData): Promise<MatchDecisionRecord> {
    const created = await this.prisma.matchDecision.create({
      data: {
        id: data.id,
        fromUserId: data.fromUserId,
        toUserId: data.toUserId,
        decision: data.decision,
        mode: data.mode,
        decidedAt: data.decidedAt,
      },
    });

    return {
      id: created.id,
      fromUserId: created.fromUserId,
      toUserId: created.toUserId,
      decision: created.decision,
      mode: created.mode,
      decidedAt: created.decidedAt,
    };
  }
}
