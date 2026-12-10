import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { PublishedQuestionRecord } from '../../domain/entities/journey-types';
import {
  IJourneyQuestionRepository,
  SaveGeneratedTierQuestionsInput,
} from '../../domain/ports/journey-question.repository.port';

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
        duoJourneyId: null,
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

  async saveGeneratedTierQuestions(input: SaveGeneratedTierQuestionsInput): Promise<boolean> {
    if (!('$transaction' in this.prisma)) {
      return false;
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM journey_tier_progress
        WHERE id = ${input.tierProgressId}::uuid
        FOR UPDATE
      `;

      const existingCount = await tx.journeyQuestion.count({
        where: { tierProgressId: input.tierProgressId },
      });
      if (existingCount > 0) {
        return false;
      }

      for (let i = 0; i < input.questions.length; i += 1) {
        const spec = input.questions[i];
        const questionId = input.generateUuid();
        const uniqueCode = `${spec.code}_${questionId.slice(0, 8)}`.slice(0, 64);

        await tx.question.create({
          data: {
            id: questionId,
            code: uniqueCode,
            tierNumber: input.tierNumber,
            category: spec.category,
            questionType: spec.questionType,
            status: 'PUBLISHED',
            isAiGenerated: input.isAiGenerated,
            duoJourneyId: input.journeyId,
            variants: {
              create: [
                {
                  id: input.generateUuid(),
                  faithMode: 'WITH_FAITH',
                  promptText: spec.withFaith.promptText,
                  helperText: spec.withFaith.helperText,
                  options: {
                    create: spec.withFaith.options.map((opt) => ({
                      id: input.generateUuid(),
                      optionKey: opt.optionKey,
                      label: opt.label,
                      orderIndex: opt.orderIndex,
                    })),
                  },
                },
                {
                  id: input.generateUuid(),
                  faithMode: 'WITHOUT_FAITH',
                  promptText: spec.withoutFaith.promptText,
                  helperText: spec.withoutFaith.helperText,
                  options: {
                    create: spec.withoutFaith.options.map((opt) => ({
                      id: input.generateUuid(),
                      optionKey: opt.optionKey,
                      label: opt.label,
                      orderIndex: opt.orderIndex,
                    })),
                  },
                },
              ],
            },
          },
        });

        await tx.journeyQuestion.create({
          data: {
            id: input.generateUuid(),
            tierProgressId: input.tierProgressId,
            questionId,
            orderIndex: i + 1,
          },
        });
      }

      await tx.journeyTierProgress.update({
        where: { id: input.tierProgressId },
        data: {
          questionsCount: input.questions.length,
          isAiGenerated: input.isAiGenerated,
        },
      });

      return true;
    });
  }
}
