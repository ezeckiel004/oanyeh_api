import { DuoJourney } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { DuoJourneyRecord } from '../../domain/entities/journey-types';
import {
  IJourneyUnitOfWork,
  InitializeJourneyPersistenceInput,
} from '../../domain/ports/journey-unit-of-work.port';

export class PrismaJourneyUnitOfWork implements IJourneyUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async initializeJourneyForMatch(
    input: InitializeJourneyPersistenceInput,
  ): Promise<DuoJourneyRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM matches WHERE id = ${input.matchId}::uuid FOR UPDATE`;

      const existing = await tx.duoJourney.findUnique({
        where: { matchId: input.matchId },
      });
      if (existing) {
        return this.toJourneyRecord(existing);
      }

      const created = await tx.duoJourney.create({
        data: {
          id: input.journeyId,
          matchId: input.matchId,
          participantAId: input.participantAId,
          participantBId: input.participantBId,
          mode: input.mode,
          faithMode: input.faithMode,
          status: 'ACTIVE',
          currentTierNumber: 1,
          totalTiers: input.totalTiers,
          startedAt: input.startedAt,
          completedAt: null,
          tiers: {
            create: input.tiers.map((tier) => ({
              id: tier.id,
              tierNumber: tier.tierNumber,
              status: tier.status,
              questionsCount: tier.questionsCount,
              unlockedAt: tier.unlockedAt,
              completedAt: null,
              questions: {
                create: tier.questions.map((question) => ({
                  id: question.id,
                  questionId: question.questionId,
                  orderIndex: question.orderIndex,
                })),
              },
            })),
          },
        },
      });

      return this.toJourneyRecord(created);
    });
  }

  private toJourneyRecord(row: DuoJourney): DuoJourneyRecord {
    return {
      id: row.id,
      matchId: row.matchId,
      participantAId: row.participantAId,
      participantBId: row.participantBId,
      mode: row.mode,
      faithMode: row.faithMode,
      status: row.status,
      currentTierNumber: row.currentTierNumber,
      totalTiers: row.totalTiers,
      startedAt: row.startedAt,
      completedAt: row.completedAt,
      updatedAt: row.updatedAt,
    };
  }
}
