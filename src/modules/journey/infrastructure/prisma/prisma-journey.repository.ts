import { DuoJourney, JourneyTierProgress, Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AdaptivePreviousTierSummary,
  AdaptiveQuestionHistoryPair,
  DuoJourneyRecord,
  JourneyQuestionRecord,
  JourneyTierProgressRecord,
  JourneyWithTiersRecord,
  OwnJourneyAnswerRecord,
  TierDetailPersistenceData,
  TierProgressCountsRecord,
} from '../../domain/entities/journey-types';
import {
  AdaptiveGenerationContextLookup,
  IJourneyRepository,
} from '../../domain/ports/journey.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaJourneyRepository implements IJourneyRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findById(journeyId: string): Promise<DuoJourneyRecord | null> {
    const row = await this.prisma.duoJourney.findUnique({
      where: { id: journeyId },
    });
    return row ? this.toJourneyRecord(row) : null;
  }

  async findByMatchId(matchId: string): Promise<DuoJourneyRecord | null> {
    const row = await this.prisma.duoJourney.findUnique({
      where: { matchId },
    });
    return row ? this.toJourneyRecord(row) : null;
  }

  async findDetailById(journeyId: string): Promise<JourneyWithTiersRecord | null> {
    const row = await this.prisma.duoJourney.findUnique({
      where: { id: journeyId },
      include: {
        tiers: {
          orderBy: { tierNumber: 'asc' },
        },
      },
    });
    return row ? this.toJourneyWithTiers(row) : null;
  }

  async findDetailByMatchId(matchId: string): Promise<JourneyWithTiersRecord | null> {
    const row = await this.prisma.duoJourney.findUnique({
      where: { matchId },
      include: {
        tiers: {
          orderBy: { tierNumber: 'asc' },
        },
      },
    });
    return row ? this.toJourneyWithTiers(row) : null;
  }

  async findJourneysForUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: DuoJourneyRecord[]; total: number }> {
    const where: Prisma.DuoJourneyWhereInput = {
      OR: [{ participantAId: userId }, { participantBId: userId }],
    };

    const [total, rows] = await Promise.all([
      this.prisma.duoJourney.count({ where }),
      this.prisma.duoJourney.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { startedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: rows.map((row) => this.toJourneyRecord(row)),
      total,
    };
  }

  async findTierProgressCounts(
    journeyId: string,
    viewerId: string,
  ): Promise<TierProgressCountsRecord[]> {
    const [tiers, answerRefs] = await Promise.all([
      this.prisma.journeyTierProgress.findMany({
        where: { journeyId },
        orderBy: { tierNumber: 'asc' },
        select: { id: true, tierNumber: true },
      }),
      // R1 structural safeguard: never select selectedOptionKey or textResponse here.
      this.prisma.journeyAnswer.findMany({
        where: { journeyId },
        select: { tierProgressId: true, authorUserId: true },
      }),
    ]);

    const myCounts = new Map<string, number>();
    const partnerCounts = new Map<string, number>();

    for (const ref of answerRefs) {
      if (ref.authorUserId === viewerId) {
        myCounts.set(ref.tierProgressId, (myCounts.get(ref.tierProgressId) ?? 0) + 1);
      } else {
        partnerCounts.set(ref.tierProgressId, (partnerCounts.get(ref.tierProgressId) ?? 0) + 1);
      }
    }

    return tiers.map((tier) => ({
      tierNumber: tier.tierNumber,
      myAnsweredCount: myCounts.get(tier.id) ?? 0,
      partnerAnsweredCount: partnerCounts.get(tier.id) ?? 0,
    }));
  }

  async findTierWithQuestionsAndProgress(
    journeyId: string,
    tierNumber: number,
    viewerId: string,
  ): Promise<TierDetailPersistenceData | null> {
    const journeyRow = await this.prisma.duoJourney.findUnique({
      where: { id: journeyId },
    });

    if (!journeyRow) {
      return null;
    }

    const tierRow = await this.prisma.journeyTierProgress.findUnique({
      where: {
        journeyId_tierNumber: {
          journeyId,
          tierNumber,
        },
      },
      include: {
        summary: {
          select: { status: true },
        },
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
      return {
        journey: this.toJourneyRecord(journeyRow),
        tier: null,
        questions: [],
        viewerAnswers: [],
        partnerAnsweredQuestionIds: new Set<string>(),
        summaryStatus: null,
      };
    }

    // R1 structural safeguard: only viewer's own answers load answer content;
    // partner query projects ONLY journeyQuestionId (never selectedOptionKey or textResponse).
    const [viewerAnswerRows, partnerAnswerRefs] = await Promise.all([
      this.prisma.journeyAnswer.findMany({
        where: {
          tierProgressId: tierRow.id,
          authorUserId: viewerId,
        },
        select: {
          id: true,
          journeyQuestionId: true,
          authorUserId: true,
          selectedOptionKey: true,
          textResponse: true,
          submittedAt: true,
        },
      }),
      this.prisma.journeyAnswer.findMany({
        where: {
          tierProgressId: tierRow.id,
          authorUserId: { not: viewerId },
        },
        select: {
          journeyQuestionId: true,
        },
      }),
    ]);

    const questions: JourneyQuestionRecord[] = tierRow.questions.map((jq) => ({
      id: jq.id,
      tierProgressId: jq.tierProgressId,
      questionId: jq.questionId,
      orderIndex: jq.orderIndex,
      category: jq.question.category,
      questionType: jq.question.questionType,
      variants: jq.question.variants.map((variant) => ({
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
    }));

    const viewerAnswers: OwnJourneyAnswerRecord[] = viewerAnswerRows.map((a) => ({
      id: a.id,
      journeyQuestionId: a.journeyQuestionId,
      authorUserId: a.authorUserId,
      selectedOptionKey: a.selectedOptionKey,
      textResponse: a.textResponse,
      submittedAt: a.submittedAt,
    }));

    const partnerAnsweredQuestionIds = new Set<string>(
      partnerAnswerRefs.map((ref) => ref.journeyQuestionId),
    );

    return {
      journey: this.toJourneyRecord(journeyRow),
      tier: this.toTierRecord(tierRow),
      questions,
      viewerAnswers,
      partnerAnsweredQuestionIds,
      summaryStatus: tierRow.summary?.status ?? null,
    };
  }

  /**
   * R1 + R7 safeguard: Loads ONLY COMPLETED tiers (< targetTierNumber) with anonymized answers.
   */
  async findAdaptiveGenerationContext(
    journeyId: string,
    targetTierNumber: number,
  ): Promise<AdaptiveGenerationContextLookup | null> {
    const journeyRow = await this.prisma.duoJourney.findUnique({
      where: { id: journeyId },
    });
    if (!journeyRow) {
      return null;
    }

    const [targetTierRow, completedTierRows, existingQuestions, consentRows] = await Promise.all([
      this.prisma.journeyTierProgress.findUnique({
        where: {
          journeyId_tierNumber: {
            journeyId,
            tierNumber: targetTierNumber,
          },
        },
        include: {
          _count: { select: { questions: true } },
        },
      }),
      this.prisma.journeyTierProgress.findMany({
        where: {
          journeyId,
          status: 'COMPLETED',
          tierNumber: { lt: targetTierNumber },
        },
        orderBy: { tierNumber: 'desc' },
        take: 3,
        include: {
          summary: { select: { summaryText: true } },
          questions: {
            orderBy: { orderIndex: 'asc' },
            include: {
              question: {
                include: {
                  variants: {
                    include: { options: true },
                  },
                },
              },
              answers: true,
            },
          },
        },
      }),
      this.prisma.journeyQuestion.findMany({
        where: {
          tierProgress: { journeyId },
        },
        include: {
          question: {
            include: {
              variants: {
                where: { faithMode: journeyRow.faithMode },
                select: { promptText: true },
              },
            },
          },
        },
      }),
      this.prisma.userConsent.findMany({
        where: {
          userId: { in: [journeyRow.participantAId, journeyRow.participantBId] },
          consentType: 'AI_SUMMARY_PROCESSING',
          revokedAt: null,
        },
        select: { userId: true },
      }),
    ]);

    const consentedIds = new Set(consentRows.map((c) => c.userId.toLowerCase()));
    const bothConsentedToAi =
      consentedIds.has(journeyRow.participantAId.toLowerCase()) &&
      consentedIds.has(journeyRow.participantBId.toLowerCase());

    const previousTiers: AdaptivePreviousTierSummary[] = [...completedTierRows]
      .sort((a, b) => a.tierNumber - b.tierNumber)
      .map((tier) => {
        const pairs: AdaptiveQuestionHistoryPair[] = tier.questions.map((jq) => {
          const variant =
            jq.question.variants.find((v) => v.faithMode === journeyRow.faithMode) ??
            jq.question.variants[0];
          const optionLabels = new Map(
            (variant?.options ?? []).map((o) => [o.optionKey, o.label]),
          );

          const ansA = jq.answers.find((a) => a.authorUserId === journeyRow.participantAId);
          const ansB = jq.answers.find((a) => a.authorUserId === journeyRow.participantBId);

          return {
            category: jq.question.category,
            promptText: variant?.promptText ?? '',
            participantAAnswer: formatAnonymizedAnswer(ansA, optionLabels),
            participantBAnswer: formatAnonymizedAnswer(ansB, optionLabels),
          };
        });

        return {
          tierNumber: tier.tierNumber,
          summaryText: tier.summary?.summaryText ?? null,
          pairs,
        };
      });

    const existingPromptTexts = existingQuestions
      .map((jq) => jq.question.variants[0]?.promptText ?? '')
      .filter((p) => p.length > 0);

    return {
      journey: this.toJourneyRecord(journeyRow),
      targetTier: targetTierRow
        ? {
            id: targetTierRow.id,
            tierNumber: targetTierRow.tierNumber,
            existingQuestionsCount: targetTierRow._count.questions,
          }
        : null,
      bothConsentedToAi,
      previousTiers,
      existingPromptTexts,
    };
  }

  private toJourneyWithTiers(
    row: DuoJourney & { tiers: JourneyTierProgress[] },
  ): JourneyWithTiersRecord {
    return {
      journey: this.toJourneyRecord(row),
      tiers: row.tiers.map((tier) => this.toTierRecord(tier)),
    };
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

  private toTierRecord(row: JourneyTierProgress): JourneyTierProgressRecord {
    return {
      id: row.id,
      journeyId: row.journeyId,
      tierNumber: row.tierNumber,
      status: row.status,
      questionsCount: row.questionsCount,
      isAiGenerated: row.isAiGenerated ?? false,
      unlockedAt: row.unlockedAt,
      completedAt: row.completedAt,
    };
  }
}

function formatAnonymizedAnswer(
  answer: { selectedOptionKey: string | null; textResponse: string | null } | undefined,
  optionLabels: Map<string, string>,
): string {
  if (!answer) {
    return '(non répondu)';
  }
  const parts: string[] = [];
  if (answer.selectedOptionKey) {
    parts.push(optionLabels.get(answer.selectedOptionKey) ?? answer.selectedOptionKey);
  }
  if (answer.textResponse && answer.textResponse.trim().length > 0) {
    parts.push(answer.textResponse.trim());
  }
  return parts.join(' — ') || '(non répondu)';
}
