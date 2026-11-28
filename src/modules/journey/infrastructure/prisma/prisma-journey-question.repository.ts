import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { PublishedQuestionRecord } from '../../domain/entities/journey-types';
import { IJourneyQuestionRepository } from '../../domain/ports/journey-question.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaJourneyQuestionRepository implements IJourneyQuestionRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findPublishedQuestionsForTiers(
    tiers: readonly number[],
    limitPerTier: number,
  ): Promise<Map<number, PublishedQuestionRecord[]>> {
    const grouped = new Map<number, PublishedQuestionRecord[]>();
    for (const tier of tiers) {
      grouped.set(tier, []);
    }

    if (tiers.length === 0 || limitPerTier <= 0) {
      return grouped;
    }

    const rows = await this.prisma.question.findMany({
      where: {
        status: 'PUBLISHED',
        tierNumber: { in: [...tiers] },
      },
      orderBy: [{ tierNumber: 'asc' }, { code: 'asc' }, { id: 'asc' }],
      include: {
        variants: {
          include: {
            options: {
              orderBy: { orderIndex: 'asc' },
            },
          },
        },
      },
    });

    for (const row of rows) {
      const hasWithFaith = row.variants.some((v) => v.faithMode === 'WITH_FAITH');
      const hasWithoutFaith = row.variants.some((v) => v.faithMode === 'WITHOUT_FAITH');
      if (!hasWithFaith || !hasWithoutFaith) {
        continue;
      }

      const bucket = grouped.get(row.tierNumber);
      if (!bucket || bucket.length >= limitPerTier) {
        continue;
      }

      bucket.push({
        id: row.id,
        code: row.code,
        tierNumber: row.tierNumber,
        category: row.category,
        questionType: row.questionType,
        variants: row.variants.map((variant) => ({
          id: variant.id,
          faithMode: variant.faithMode,
          promptText: variant.promptText,
          helperText: variant.helperText,
          options: variant.options.map((opt) => ({
            optionKey: opt.optionKey,
            label: opt.label,
            orderIndex: opt.orderIndex,
          })),
        })),
      });
    }

    return grouped;
  }
}
