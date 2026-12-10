import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AnswerJourneyQuestionRecord,
  AnswerJourneyRecord,
  AnswerParticipantFaithState,
  AnswerTierProgressRecord,
  JourneyAnswerRecord,
  TierRevelationLookupData,
} from '../../domain/entities/answer-types';
import { IAnswersRepository } from '../../domain/ports/answers-repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaAnswersRepository implements IAnswersRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findTierRevelationLookup(
    journeyId: string,
    tierNumber: number,
  ): Promise<TierRevelationLookupData | null> {
    const journeyRow = await this.prisma.duoJourney.findUnique({
      where: { id: journeyId },
    });

    if (!journeyRow) {
      return null;
    }

    const journey: AnswerJourneyRecord = {
      id: journeyRow.id,
      matchId: journeyRow.matchId,
      participantAId: journeyRow.participantAId,
      participantBId: journeyRow.participantBId,
      faithMode: journeyRow.faithMode,
      status: journeyRow.status,
      currentTierNumber: journeyRow.currentTierNumber,
      totalTiers: journeyRow.totalTiers,
    };

    const [tierRow, nextTierRow] = await Promise.all([
      this.prisma.journeyTierProgress.findUnique({
        where: {
          journeyId_tierNumber: {
            journeyId,
            tierNumber,
          },
        },
        include: {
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
      }),
      tierNumber < journeyRow.totalTiers
        ? this.prisma.journeyTierProgress.findUnique({
            where: {
              journeyId_tierNumber: {
                journeyId,
                tierNumber: tierNumber + 1,
              },
            },
            select: { status: true, unlockedAt: true },
          })
        : Promise.resolve(null),
    ]);

    if (!tierRow) {
      return {
        journey,
        tier: null,
        nextTierStatus: null,
        nextTierUnlockedAt: null,
        questions: [],
        answers: [],
        participantAState: null,
        participantBState: null,
      };
    }

    const answerRows = await this.prisma.journeyAnswer.findMany({
      where: { tierProgressId: tierRow.id },
      orderBy: { submittedAt: 'asc' },
    });

    let participantAState: AnswerParticipantFaithState | null = null;
    let participantBState: AnswerParticipantFaithState | null = null;

    if (journey.faithMode === 'WITH_FAITH' && tierRow.status !== 'COMPLETED') {
      const profiles = await this.prisma.userProfile.findMany({
        where: {
          userId: { in: [journey.participantAId, journey.participantBId] },
        },
        include: {
          user: {
            select: {
              consents: {
                where: {
                  consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
                  revokedAt: null,
                },
                select: { id: true },
                take: 1,
              },
            },
          },
        },
      });

      for (const profile of profiles) {
        const state: AnswerParticipantFaithState = {
          userId: profile.userId,
          faithPreference: profile.faithPreference,
          hasActiveFaithConsent: profile.user.consents.length > 0,
        };
        if (profile.userId === journey.participantAId) {
          participantAState = state;
        } else if (profile.userId === journey.participantBId) {
          participantBState = state;
        }
      }
    }

    const tier: AnswerTierProgressRecord = {
      id: tierRow.id,
      journeyId: tierRow.journeyId,
      tierNumber: tierRow.tierNumber,
      status: tierRow.status,
      questionsCount: tierRow.questionsCount,
      unlockedAt: tierRow.unlockedAt,
      completedAt: tierRow.completedAt,
    };

    const questions: AnswerJourneyQuestionRecord[] = tierRow.questions.map((jq) => ({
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

    const answers: JourneyAnswerRecord[] = answerRows.map((a) => ({
      id: a.id,
      journeyId: a.journeyId,
      tierProgressId: a.tierProgressId,
      journeyQuestionId: a.journeyQuestionId,
      authorUserId: a.authorUserId,
      selectedOptionKey: a.selectedOptionKey,
      textResponse: a.textResponse,
      submittedAt: a.submittedAt,
    }));

    return {
      journey,
      tier,
      nextTierStatus: nextTierRow?.status ?? null,
      nextTierUnlockedAt: nextTierRow?.unlockedAt ?? null,
      questions,
      answers,
      participantAState,
      participantBState,
    };
  }
}
