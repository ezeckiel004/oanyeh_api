import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AnswerJourneyQuestionRecord,
  AnswerJourneyRecord,
  AnswerParticipantFaithState,
  AnswerTierProgressRecord,
  FaithPreference,
  JourneyAnswerRecord,
  TierStatus,
} from '../../domain/entities/answer-types';
import {
  AnswerJourneyNotFoundError,
  AnswerQuestionNotFoundError,
  AnswerTierNotFoundError,
  QuestionAlreadyAnsweredError,
} from '../../domain/errors/answers.errors';
import { RevelationPolicy } from '../../domain/policies/revelation.policy';
import {
  IAnswersUnitOfWork,
  SubmitAnswerTxInput,
  SubmitAnswerTxOutcome,
} from '../../domain/ports/answers-unit-of-work.port';
import { DAILY_TIER_LIMIT, normalizeUuid } from '../../domain/value-objects/answer-values.vo';

export class PrismaAnswersUnitOfWork implements IAnswersUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async submitAnswerInTransaction(input: SubmitAnswerTxInput): Promise<SubmitAnswerTxOutcome> {
    const journeyId = normalizeUuid(input.journeyId);
    const authorUserId = normalizeUuid(input.authorUserId);
    const journeyQuestionId = normalizeUuid(input.journeyQuestionId);

    return this.prisma.$transaction(async (tx) => {
      const preCheckJourney = await tx.duoJourney.findUnique({
        where: { id: journeyId },
        select: {
          id: true,
          participantAId: true,
          participantBId: true,
        },
      });

      if (!preCheckJourney) {
        throw new AnswerJourneyNotFoundError();
      }

      RevelationPolicy.assertParticipant(preCheckJourney, authorUserId);

      // R2 pessimistic row lock on journey_tier_progress to serialize concurrent completions on tier k.
      await tx.$queryRaw`
        SELECT id FROM journey_tier_progress
        WHERE journey_id = ${journeyId}::uuid AND tier_number = ${input.tierNumber}
        FOR UPDATE
      `;

      const freshJourneyRow = await tx.duoJourney.findUnique({
        where: { id: journeyId },
      });
      if (!freshJourneyRow) {
        throw new AnswerJourneyNotFoundError();
      }

      const journey: AnswerJourneyRecord = {
        id: freshJourneyRow.id,
        matchId: freshJourneyRow.matchId,
        participantAId: freshJourneyRow.participantAId,
        participantBId: freshJourneyRow.participantBId,
        faithMode: freshJourneyRow.faithMode,
        status: freshJourneyRow.status,
        currentTierNumber: freshJourneyRow.currentTierNumber,
        totalTiers: freshJourneyRow.totalTiers,
      };

      const tierRow = await tx.journeyTierProgress.findUnique({
        where: {
          journeyId_tierNumber: {
            journeyId,
            tierNumber: input.tierNumber,
          },
        },
        include: {
          summary: {
            select: { id: true },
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
        throw new AnswerTierNotFoundError();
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

      const targetQuestion = questions.find((q) => normalizeUuid(q.id) === journeyQuestionId);

      if (!targetQuestion) {
        throw new AnswerQuestionNotFoundError();
      }

      const existingAnswerRows = await tx.journeyAnswer.findMany({
        where: { tierProgressId: tierRow.id },
      });

      const existingAnswers: JourneyAnswerRecord[] = existingAnswerRows.map((a) => ({
        id: a.id,
        journeyId: a.journeyId,
        tierProgressId: a.tierProgressId,
        journeyQuestionId: a.journeyQuestionId,
        authorUserId: a.authorUserId,
        selectedOptionKey: a.selectedOptionKey,
        textResponse: a.textResponse,
        submittedAt: a.submittedAt,
      }));

      RevelationPolicy.canSubmitAnswer(
        journey,
        tier,
        authorUserId,
        targetQuestion.id,
        existingAnswers,
        input.submittedAt,
      );

      const effectiveFaithMode = await this.resolveEffectiveFaithMode(tx, journey, tier.status);
      const validated = RevelationPolicy.validateAnswerInput(targetQuestion, effectiveFaithMode, {
        selectedOptionKey: input.selectedOptionKey,
        textResponse: input.textResponse,
      });

      let createdAnswerRow;
      try {
        createdAnswerRow = await tx.journeyAnswer.create({
          data: {
            id: input.answerId,
            journeyId: journey.id,
            tierProgressId: tier.id,
            journeyQuestionId: targetQuestion.id,
            authorUserId,
            selectedOptionKey: validated.selectedOptionKey,
            textResponse: validated.textResponse,
            submittedAt: input.submittedAt,
          },
        });
      } catch (error: unknown) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new QuestionAlreadyAnsweredError(targetQuestion.id);
        }
        throw error;
      }

      const allAnswers: JourneyAnswerRecord[] = [
        ...existingAnswers,
        {
          id: createdAnswerRow.id,
          journeyId: createdAnswerRow.journeyId,
          tierProgressId: createdAnswerRow.tierProgressId,
          journeyQuestionId: createdAnswerRow.journeyQuestionId,
          authorUserId: createdAnswerRow.authorUserId,
          selectedOptionKey: createdAnswerRow.selectedOptionKey,
          textResponse: createdAnswerRow.textResponse,
          submittedAt: createdAnswerRow.submittedAt,
        },
      ];

      const myAnsweredQuestions = new Set(
        allAnswers
          .filter((a) => normalizeUuid(a.authorUserId) === authorUserId)
          .map((a) => normalizeUuid(a.journeyQuestionId)),
      );
      const myAnsweredCount = myAnsweredQuestions.size;

      const justRevealed = RevelationPolicy.areBothParticipantsCompleted(
        tier,
        questions,
        allAnswers,
        journey.participantAId,
        journey.participantBId,
      );

      let nextTierUnlocked = false;
      let unlockedTierNumber: number | null = null;
      let nextTierAvailableAt: Date | null = null;
      let journeyCompleted = false;
      let summaryId: string | null = null;
      let finalTierStatus: TierStatus = tier.status;
      let revealedAt: Date | null = null;

      if (justRevealed) {
        finalTierStatus = 'COMPLETED';
        revealedAt = input.submittedAt;

        await tx.journeyTierProgress.update({
          where: { id: tier.id },
          data: {
            status: 'COMPLETED',
            completedAt: input.submittedAt,
          },
        });

        if (tier.tierNumber < journey.totalTiers) {
          const nextTierNum = tier.tierNumber + 1;
          const utcDayStart = new Date(
            Date.UTC(
              input.submittedAt.getUTCFullYear(),
              input.submittedAt.getUTCMonth(),
              input.submittedAt.getUTCDate(),
              0,
              0,
              0,
              0,
            ),
          );
          const completedTodayCount = await tx.journeyTierProgress.count({
            where: {
              journeyId: journey.id,
              status: 'COMPLETED',
              completedAt: { gte: utcDayStart },
            },
          });

          const dailyLimitReached = completedTodayCount >= DAILY_TIER_LIMIT;
          const nextMidnight = new Date(
            Date.UTC(
              input.submittedAt.getUTCFullYear(),
              input.submittedAt.getUTCMonth(),
              input.submittedAt.getUTCDate() + 1,
              0,
              0,
              0,
              0,
            ),
          );
          const nextUnlockedAt = dailyLimitReached ? nextMidnight : input.submittedAt;

          await tx.journeyTierProgress.updateMany({
            where: {
              journeyId: journey.id,
              tierNumber: nextTierNum,
              status: 'LOCKED',
            },
            data: {
              status: 'IN_PROGRESS',
              unlockedAt: nextUnlockedAt,
            },
          });

          await tx.duoJourney.update({
            where: { id: journey.id },
            data: {
              currentTierNumber: nextTierNum,
            },
          });

          nextTierUnlocked = !dailyLimitReached;
          unlockedTierNumber = dailyLimitReached ? null : nextTierNum;
          nextTierAvailableAt = dailyLimitReached ? nextMidnight : null;
        } else {
          await tx.duoJourney.update({
            where: { id: journey.id },
            data: {
              status: 'COMPLETED',
              completedAt: input.submittedAt,
            },
          });
          journeyCompleted = true;
        }

        if (tierRow.summary) {
          summaryId = tierRow.summary.id;
        } else {
          const createdSummary = await tx.tierSummary.create({
            data: {
              id: input.summaryId,
              tierProgressId: tier.id,
              journeyId: journey.id,
              tierNumber: tier.tierNumber,
              status: 'PENDING',
              source: 'HEURISTIC_FALLBACK',
            },
            select: { id: true },
          });
          summaryId = createdSummary.id;
        }
      }

      return {
        journeyId: journey.id,
        tierProgressId: tier.id,
        tierNumber: tier.tierNumber,
        tierStatus: finalTierStatus,
        participantAId: journey.participantAId,
        participantBId: journey.participantBId,
        partnerUserId: RevelationPolicy.resolvePartnerId(journey, authorUserId),
        myAnswer: {
          answerId: createdAnswerRow.id,
          selectedOptionKey: createdAnswerRow.selectedOptionKey,
          selectedOptionLabel: validated.selectedOptionLabel,
          textResponse: createdAnswerRow.textResponse,
          submittedAt: createdAnswerRow.submittedAt,
        },
        myAnsweredCount,
        totalQuestions: questions.length,
        justRevealed,
        nextTierUnlocked,
        unlockedTierNumber,
        nextTierAvailableAt,
        journeyCompleted,
        summaryId,
        revealedAt,
      };
    });
  }

  private async resolveEffectiveFaithMode(
    tx: Prisma.TransactionClient,
    journey: AnswerJourneyRecord,
    tierStatus: TierStatus,
  ): Promise<FaithPreference> {
    if (journey.faithMode === 'WITHOUT_FAITH') {
      return 'WITHOUT_FAITH';
    }

    const profiles = await tx.userProfile.findMany({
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

    let participantAState: AnswerParticipantFaithState | null = null;
    let participantBState: AnswerParticipantFaithState | null = null;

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

    return RevelationPolicy.resolveEffectiveFaithMode(
      journey.faithMode,
      tierStatus,
      participantAState,
      participantBState,
    );
  }
}
