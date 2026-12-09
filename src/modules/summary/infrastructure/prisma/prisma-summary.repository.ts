import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  SummaryAnswerRecord,
  SummaryGenerationSourceBundle,
  SummaryJourneyRecord,
  SummaryLookupData,
  SummaryQuestionRecord,
  SummaryTierProgressRecord,
  TierSummaryRecord,
} from '../../domain/entities/summary-types';
import {
  ISummaryRepository,
  SaveFailedSummaryInput,
  SaveReadySummaryInput,
} from '../../domain/ports/summary-repository.port';
import { normalizeUuid } from '../../domain/value-objects/summary-values.vo';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaSummaryRepository implements ISummaryRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findTierSummaryLookup(
    journeyId: string,
    tierNumber: number,
  ): Promise<SummaryLookupData | null> {
    const normalizedJourneyId = normalizeUuid(journeyId);

    const journeyRow = await this.prisma.duoJourney.findUnique({
      where: { id: normalizedJourneyId },
    });
    if (!journeyRow) {
      return null;
    }

    const journey: SummaryJourneyRecord = {
      id: journeyRow.id,
      participantAId: journeyRow.participantAId,
      participantBId: journeyRow.participantBId,
      faithMode: journeyRow.faithMode,
      status: journeyRow.status,
      totalTiers: journeyRow.totalTiers,
    };

    const tierRow = await this.prisma.journeyTierProgress.findUnique({
      where: {
        journeyId_tierNumber: {
          journeyId: normalizedJourneyId,
          tierNumber,
        },
      },
      include: {
        summary: true,
      },
    });

    if (!tierRow) {
      return {
        journey,
        tier: null,
        summary: null,
      };
    }

    const tier: SummaryTierProgressRecord = {
      id: tierRow.id,
      journeyId: tierRow.journeyId,
      tierNumber: tierRow.tierNumber,
      status: tierRow.status,
      questionsCount: tierRow.questionsCount,
      completedAt: tierRow.completedAt,
    };

    return {
      journey,
      tier,
      summary: tierRow.summary ? this.mapSummaryRecord(tierRow.summary) : null,
    };
  }

  async findGenerationBundle(
    journeyId: string,
    tierNumber: number,
  ): Promise<SummaryGenerationSourceBundle | null> {
    const normalizedJourneyId = normalizeUuid(journeyId);

    const journeyRow = await this.prisma.duoJourney.findUnique({
      where: { id: normalizedJourneyId },
    });
    if (!journeyRow) {
      return null;
    }

    const tierRow = await this.prisma.journeyTierProgress.findUnique({
      where: {
        journeyId_tierNumber: {
          journeyId: normalizedJourneyId,
          tierNumber,
        },
      },
      include: {
        summary: true,
        questions: {
          orderBy: { orderIndex: 'asc' },
          include: {
            question: {
              include: {
                variants: {
                  include: {
                    options: {
                      orderBy: { orderIndex: 'asc' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!tierRow) {
      return null;
    }

    const [answerRows, consentRows] = await Promise.all([
      this.prisma.journeyAnswer.findMany({
        where: { tierProgressId: tierRow.id },
        select: {
          journeyQuestionId: true,
          authorUserId: true,
          selectedOptionKey: true,
          textResponse: true,
        },
      }),
      this.prisma.userConsent.findMany({
        where: {
          userId: { in: [journeyRow.participantAId, journeyRow.participantBId] },
          consentType: 'AI_SUMMARY_PROCESSING',
          revokedAt: null,
        },
        select: {
          userId: true,
        },
      }),
    ]);

    const consentedUserIds = new Set(consentRows.map((row) => normalizeUuid(row.userId)));

    const journey: SummaryJourneyRecord = {
      id: journeyRow.id,
      participantAId: journeyRow.participantAId,
      participantBId: journeyRow.participantBId,
      faithMode: journeyRow.faithMode,
      status: journeyRow.status,
      totalTiers: journeyRow.totalTiers,
    };

    const tier: SummaryTierProgressRecord = {
      id: tierRow.id,
      journeyId: tierRow.journeyId,
      tierNumber: tierRow.tierNumber,
      status: tierRow.status,
      questionsCount: tierRow.questionsCount,
      completedAt: tierRow.completedAt,
    };

    const questions: SummaryQuestionRecord[] = tierRow.questions.map((jq) => ({
      journeyQuestionId: jq.id,
      orderIndex: jq.orderIndex,
      category: jq.question.category,
      questionType: jq.question.questionType,
      variants: jq.question.variants.map((variant) => ({
        faithMode: variant.faithMode,
        promptText: variant.promptText,
        options: variant.options.map((opt) => ({
          optionKey: opt.optionKey,
          label: opt.label,
          orderIndex: opt.orderIndex,
        })),
      })),
    }));

    const answers: SummaryAnswerRecord[] = answerRows.map((a) => ({
      journeyQuestionId: a.journeyQuestionId,
      authorUserId: a.authorUserId,
      selectedOptionKey: a.selectedOptionKey,
      textResponse: a.textResponse,
    }));

    return {
      journey,
      tier,
      summary: tierRow.summary ? this.mapSummaryRecord(tierRow.summary) : null,
      questions,
      answers,
      participantAConsent: consentedUserIds.has(normalizeUuid(journeyRow.participantAId)),
      participantBConsent: consentedUserIds.has(normalizeUuid(journeyRow.participantBId)),
    };
  }

  async saveReadySummary(input: SaveReadySummaryInput): Promise<TierSummaryRecord> {
    const row = await this.prisma.tierSummary.upsert({
      where: { tierProgressId: input.tierProgressId },
      create: {
        id: input.summaryId,
        tierProgressId: input.tierProgressId,
        journeyId: input.journeyId,
        tierNumber: input.tierNumber,
        status: 'READY',
        source: input.source,
        headline: input.headline,
        summaryText: input.summaryText,
        sharedPoints: input.sharedPoints,
        topicsToExplore: input.topicsToExplore,
        suggestedIcebreakers: input.suggestedIcebreakers,
        convergencePercentage: input.convergencePercentage,
        failureReason: null,
        generatedAt: input.generatedAt,
      },
      update: {
        status: 'READY',
        source: input.source,
        headline: input.headline,
        summaryText: input.summaryText,
        sharedPoints: input.sharedPoints,
        topicsToExplore: input.topicsToExplore,
        suggestedIcebreakers: input.suggestedIcebreakers,
        convergencePercentage: input.convergencePercentage,
        failureReason: null,
        generatedAt: input.generatedAt,
      },
    });

    return this.mapSummaryRecord(row);
  }

  async saveFailedSummary(input: SaveFailedSummaryInput): Promise<TierSummaryRecord> {
    const row = await this.prisma.tierSummary.upsert({
      where: { tierProgressId: input.tierProgressId },
      create: {
        id: input.summaryId,
        tierProgressId: input.tierProgressId,
        journeyId: input.journeyId,
        tierNumber: input.tierNumber,
        status: 'FAILED',
        source: input.source,
        failureReason: input.failureReason,
        convergencePercentage: null,
        generatedAt: null,
      },
      update: {
        status: 'FAILED',
        source: input.source,
        failureReason: input.failureReason,
        convergencePercentage: null,
        generatedAt: null,
      },
    });

    return this.mapSummaryRecord(row);
  }

  private mapSummaryRecord(row: {
    id: string;
    tierProgressId: string;
    journeyId: string;
    tierNumber: number;
    status: 'PENDING' | 'READY' | 'FAILED';
    source: 'AI_EXTERNAL' | 'HEURISTIC_FALLBACK';
    headline: string | null;
    summaryText: string | null;
    sharedPoints: string[];
    topicsToExplore: string[];
    suggestedIcebreakers: string[];
    convergencePercentage: number | null;
    failureReason: string | null;
    generatedAt: Date | null;
  }): TierSummaryRecord {
    return {
      id: row.id,
      tierProgressId: row.tierProgressId,
      journeyId: row.journeyId,
      tierNumber: row.tierNumber,
      status: row.status,
      source: row.source,
      headline: row.headline,
      summaryText: row.summaryText,
      sharedPoints: [...row.sharedPoints],
      topicsToExplore: [...row.topicsToExplore],
      suggestedIcebreakers: [...row.suggestedIcebreakers],
      convergencePercentage: row.convergencePercentage,
      failureReason: row.failureReason,
      generatedAt: row.generatedAt,
    };
  }
}
