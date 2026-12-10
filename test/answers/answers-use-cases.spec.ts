import { GetTierRevelationUseCase } from '../../src/modules/answers/application/use-cases/get-tier-revelation.use-case';
import { SubmitAnswerUseCase } from '../../src/modules/answers/application/use-cases/submit-answer.use-case';
import {
  AnswerJourneyNotFoundError,
  AnswerTierNotFoundError,
  InvalidAnswerTierNumberError,
  TierNotRevealedError,
} from '../../src/modules/answers/domain/errors/answers.errors';
import { IAnswersRepository } from '../../src/modules/answers/domain/ports/answers-repository.port';
import {
  IAnswersUnitOfWork,
  SubmitAnswerTxOutcome,
} from '../../src/modules/answers/domain/ports/answers-unit-of-work.port';
import { ISummaryJobProducer } from '../../src/modules/answers/domain/ports/summary-job-producer.port';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import {
  JOURNEY_PARTNER_ANSWERED_EVENT,
  JOURNEY_TIER_REVEALED_EVENT,
  JourneyPartnerAnsweredEvent,
  JourneyTierRevealedEvent,
} from '../../src/shared/events/journey.events';

describe('Answers Use Cases (Unit)', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const JOURNEY_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const TIER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const QUESTION_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const FIXED_NOW = new Date('2026-11-28T14:30:00.000Z');

  const fixedClock: IClock = {
    now: () => new Date(FIXED_NOW.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };

  function makeIdGen(...ids: string[]): IIdGenerator {
    let idx = 0;
    return {
      nextUuid: () => {
        const next = ids[idx] ?? `gen-${idx}`;
        idx += 1;
        return next;
      },
    };
  }

  describe('SubmitAnswerUseCase', () => {
    it('emits JourneyPartnerAnsweredEvent (without answer content) when tier is not yet revealed', async () => {
      const outcome: SubmitAnswerTxOutcome = {
        journeyId: JOURNEY_ID,
        tierProgressId: TIER_ID,
        tierNumber: 1,
        tierStatus: 'IN_PROGRESS',
        participantAId: USER_A,
        participantBId: USER_B,
        partnerUserId: USER_B,
        myAnswer: {
          answerId: 'ans-1',
          selectedOptionKey: 'OPT_1',
          selectedOptionLabel: 'Option 1',
          textResponse: 'Secret text from A',
          submittedAt: FIXED_NOW,
        },
        myAnsweredCount: 5,
        totalQuestions: 5,
        justRevealed: false,
        nextTierUnlocked: false,
        unlockedTierNumber: null,
        journeyCompleted: false,
        summaryId: null,
        revealedAt: null,
        nextTierAvailableAt: null,
      };

      const unitOfWork: IAnswersUnitOfWork = {
        submitAnswerInTransaction: jest.fn().mockResolvedValue(outcome),
      };
      const summaryJobProducer: ISummaryJobProducer = {
        enqueueGenerateTierSummary: jest.fn().mockResolvedValue(undefined),
      };
      const eventBus: IDomainEventBus = {
        publish: jest.fn().mockResolvedValue(undefined),
        publishAll: jest.fn().mockResolvedValue(undefined),
      };

      const useCase = new SubmitAnswerUseCase(
        unitOfWork,
        summaryJobProducer,
        eventBus,
        fixedClock,
        makeIdGen('ans-1', 'sum-1'),
      );

      const res = await useCase.execute({
        userId: ` ${USER_A.toUpperCase()} `,
        journeyId: ` ${JOURNEY_ID.toUpperCase()} `,
        tierNumber: 1,
        journeyQuestionId: ` ${QUESTION_ID.toUpperCase()} `,
        selectedOptionKey: 'OPT_1',
        textResponse: 'Secret text from A',
        correlationId: 'req-123',
      });

      expect(unitOfWork.submitAnswerInTransaction).toHaveBeenCalledWith({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        journeyQuestionId: QUESTION_ID,
        authorUserId: USER_A,
        answerId: 'ans-1',
        summaryId: 'sum-1',
        selectedOptionKey: 'OPT_1',
        textResponse: 'Secret text from A',
        submittedAt: FIXED_NOW,
      });

      expect(summaryJobProducer.enqueueGenerateTierSummary).not.toHaveBeenCalled();
      expect(eventBus.publish).toHaveBeenCalledTimes(1);
      const publishedEvent = (eventBus.publish as jest.Mock).mock
        .calls[0][0] as JourneyPartnerAnsweredEvent;
      expect(publishedEvent).toBeInstanceOf(JourneyPartnerAnsweredEvent);
      expect(publishedEvent.eventName).toBe(JOURNEY_PARTNER_ANSWERED_EVENT);
      expect(publishedEvent.correlationId).toBe('req-123');
      expect(publishedEvent.payload).toEqual({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        actorUserId: USER_A,
        partnerUserId: USER_B,
        actorAnsweredCount: 5,
        totalQuestions: 5,
        actorCompletedTier: true,
      });
      expect(JSON.stringify(publishedEvent)).not.toContain('Secret text from A');
      expect(JSON.stringify(publishedEvent)).not.toContain('OPT_1');

      expect(res).toEqual({
        myAnswer: {
          answerId: 'ans-1',
          selectedOptionKey: 'OPT_1',
          selectedOptionLabel: 'Option 1',
          textResponse: 'Secret text from A',
          submittedAt: FIXED_NOW.toISOString(),
        },
        tierNumber: 1,
        tierStatus: 'IN_PROGRESS',
        myAnsweredCount: 5,
        totalQuestions: 5,
        justRevealed: false,
        nextTierUnlocked: false,
        unlockedTierNumber: null,
        nextTierAvailableAt: null,
      });
      expect('partnerAnswer' in res).toBe(false);
    });

    it('enqueues summary.generate job and emits JourneyTierRevealedEvent when tier is revealed', async () => {
      const outcome: SubmitAnswerTxOutcome = {
        journeyId: JOURNEY_ID,
        tierProgressId: TIER_ID,
        tierNumber: 2,
        tierStatus: 'COMPLETED',
        participantAId: USER_A,
        participantBId: USER_B,
        partnerUserId: USER_A,
        myAnswer: {
          answerId: 'ans-2',
          selectedOptionKey: null,
          selectedOptionLabel: null,
          textResponse: 'Ma réponse ouverte',
          submittedAt: FIXED_NOW,
        },
        myAnsweredCount: 5,
        totalQuestions: 5,
        justRevealed: true,
        nextTierUnlocked: true,
        unlockedTierNumber: 3,
        journeyCompleted: false,
        summaryId: 'sum-2',
        revealedAt: FIXED_NOW,
        nextTierAvailableAt: null,
      };

      const unitOfWork: IAnswersUnitOfWork = {
        submitAnswerInTransaction: jest.fn().mockResolvedValue(outcome),
      };
      const summaryJobProducer: ISummaryJobProducer = {
        enqueueGenerateTierSummary: jest.fn().mockResolvedValue(undefined),
      };
      const eventBus: IDomainEventBus = {
        publish: jest.fn().mockResolvedValue(undefined),
        publishAll: jest.fn().mockResolvedValue(undefined),
      };

      const useCase = new SubmitAnswerUseCase(
        unitOfWork,
        summaryJobProducer,
        eventBus,
        fixedClock,
        makeIdGen('ans-2', 'sum-2'),
      );

      const res = await useCase.execute({
        userId: USER_B,
        journeyId: JOURNEY_ID,
        tierNumber: 2,
        journeyQuestionId: QUESTION_ID,
        textResponse: 'Ma réponse ouverte',
        correlationId: 'req-456',
      });

      expect(summaryJobProducer.enqueueGenerateTierSummary).toHaveBeenCalledWith({
        journeyId: JOURNEY_ID,
        tierNumber: 2,
        tierProgressId: TIER_ID,
        summaryId: 'sum-2',
        correlationId: 'req-456',
      });

      expect(eventBus.publish).toHaveBeenCalledTimes(1);
      const publishedEvent = (eventBus.publish as jest.Mock).mock
        .calls[0][0] as JourneyTierRevealedEvent;
      expect(publishedEvent).toBeInstanceOf(JourneyTierRevealedEvent);
      expect(publishedEvent.eventName).toBe(JOURNEY_TIER_REVEALED_EVENT);
      expect(publishedEvent.payload).toEqual({
        journeyId: JOURNEY_ID,
        tierNumber: 2,
        participantAId: USER_A,
        participantBId: USER_B,
        unlockedTierNumber: 3,
        journeyCompleted: false,
        revealedAt: FIXED_NOW,
      });
      expect(res.justRevealed).toBe(true);
      expect(res.nextTierUnlocked).toBe(true);
      expect(res.unlockedTierNumber).toBe(3);
    });

    it('handles tier 5 completion (summaryId null fallback branch) and rejects invalid tierNumber', async () => {
      const unitOfWork: IAnswersUnitOfWork = {
        submitAnswerInTransaction: jest.fn().mockResolvedValue({
          journeyId: JOURNEY_ID,
          tierProgressId: TIER_ID,
          tierNumber: 5,
          tierStatus: 'COMPLETED',
          participantAId: USER_A,
          participantBId: USER_B,
          partnerUserId: USER_A,
          myAnswer: {
            answerId: 'ans-5',
            selectedOptionKey: 'OPT_1',
            selectedOptionLabel: 'Opt 1',
            textResponse: null,
            submittedAt: FIXED_NOW,
          },
          myAnsweredCount: 5,
          totalQuestions: 5,
          justRevealed: true,
          nextTierUnlocked: false,
          unlockedTierNumber: null,
          journeyCompleted: true,
          summaryId: null,
          revealedAt: null,
          nextTierAvailableAt: null,
        } satisfies SubmitAnswerTxOutcome),
      };
      const summaryJobProducer: ISummaryJobProducer = {
        enqueueGenerateTierSummary: jest.fn().mockResolvedValue(undefined),
      };
      const eventBus: IDomainEventBus = {
        publish: jest.fn().mockResolvedValue(undefined),
        publishAll: jest.fn().mockResolvedValue(undefined),
      };

      const useCase = new SubmitAnswerUseCase(
        unitOfWork,
        summaryJobProducer,
        eventBus,
        fixedClock,
        makeIdGen('ans-5', 'sum-5'),
      );

      await expect(
        useCase.execute({
          userId: USER_B,
          journeyId: JOURNEY_ID,
          tierNumber: 31,
          journeyQuestionId: QUESTION_ID,
        }),
      ).rejects.toThrow(InvalidAnswerTierNumberError);

      const res = await useCase.execute({
        userId: USER_B,
        journeyId: JOURNEY_ID,
        tierNumber: 5,
        journeyQuestionId: QUESTION_ID,
        selectedOptionKey: 'OPT_1',
      });

      expect(res.nextTierUnlocked).toBe(false);
      expect(res.unlockedTierNumber).toBeNull();
      expect(summaryJobProducer.enqueueGenerateTierSummary).not.toHaveBeenCalled();
      expect(eventBus.publish).toHaveBeenCalledTimes(1);
    });
  });

  describe('GetTierRevelationUseCase', () => {
    it('throws AnswerJourneyNotFoundError and AnswerTierNotFoundError when records are missing', async () => {
      const repo: IAnswersRepository = {
        findTierRevelationLookup: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({
            journey: {
              id: JOURNEY_ID,
              matchId: 'm-1',
              participantAId: USER_A,
              participantBId: USER_B,
              faithMode: 'WITHOUT_FAITH',
              status: 'ACTIVE',
              currentTierNumber: 1,
              totalTiers: 5,
            },
            tier: null,
            nextTierStatus: null,
            questions: [],
            answers: [],
            participantAState: null,
            participantBState: null,
          }),
      };

      const useCase = new GetTierRevelationUseCase(repo);

      await expect(
        useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(AnswerJourneyNotFoundError);

      await expect(
        useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(AnswerTierNotFoundError);
    });

    it('rejects with 403 TIER_NOT_REVEALED when tier is not completed, and projects revelation when completed', async () => {
      const questions = Array.from({ length: 5 }, (_, idx) => ({
        id: `q-${idx + 1}`,
        tierProgressId: TIER_ID,
        questionId: `cq-${idx + 1}`,
        orderIndex: idx + 1,
        category: 'VALUES' as const,
        questionType: 'SINGLE_CHOICE' as const,
        variants: [
          {
            id: `v-${idx + 1}`,
            faithMode: 'WITHOUT_FAITH' as const,
            promptText: `Question ${idx + 1}`,
            helperText: null,
            options: [{ optionKey: 'OPT_1', label: `Opt 1 (${idx + 1})`, orderIndex: 1 }],
          },
        ],
      }));

      const repo: IAnswersRepository = {
        findTierRevelationLookup: jest
          .fn()
          .mockResolvedValueOnce({
            journey: {
              id: JOURNEY_ID,
              matchId: 'm-1',
              participantAId: USER_A,
              participantBId: USER_B,
              faithMode: 'WITHOUT_FAITH',
              status: 'ACTIVE',
              currentTierNumber: 1,
              totalTiers: 5,
            },
            tier: {
              id: TIER_ID,
              journeyId: JOURNEY_ID,
              tierNumber: 1,
              status: 'IN_PROGRESS',
              questionsCount: 5,
              unlockedAt: FIXED_NOW,
              completedAt: null,
            },
            nextTierStatus: 'LOCKED',
            questions,
            answers: [],
            participantAState: null,
            participantBState: null,
          })
          .mockResolvedValueOnce({
            journey: {
              id: JOURNEY_ID,
              matchId: 'm-1',
              participantAId: USER_A,
              participantBId: USER_B,
              faithMode: 'WITHOUT_FAITH',
              status: 'ACTIVE',
              currentTierNumber: 2,
              totalTiers: 5,
            },
            tier: {
              id: TIER_ID,
              journeyId: JOURNEY_ID,
              tierNumber: 1,
              status: 'COMPLETED',
              questionsCount: 5,
              unlockedAt: FIXED_NOW,
              completedAt: FIXED_NOW,
            },
            nextTierStatus: 'IN_PROGRESS',
            questions,
            answers: [
              ...questions.map((q, idx) => ({
                id: `ans-a-${idx + 1}`,
                journeyId: JOURNEY_ID,
                tierProgressId: TIER_ID,
                journeyQuestionId: q.id,
                authorUserId: USER_A,
                selectedOptionKey: 'OPT_1',
                textResponse: null,
                submittedAt: FIXED_NOW,
              })),
              ...questions.map((q, idx) => ({
                id: `ans-b-${idx + 1}`,
                journeyId: JOURNEY_ID,
                tierProgressId: TIER_ID,
                journeyQuestionId: q.id,
                authorUserId: USER_B,
                selectedOptionKey: 'OPT_1',
                textResponse: null,
                submittedAt: FIXED_NOW,
              })),
            ],
            participantAState: null,
            participantBState: null,
          }),
      };

      const useCase = new GetTierRevelationUseCase(repo);

      await expect(
        useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(TierNotRevealedError);

      const res = await useCase.execute({
        userId: ` ${USER_A.toUpperCase()} `,
        journeyId: ` ${JOURNEY_ID.toUpperCase()} `,
        tierNumber: 1,
      });

      expect(res.revealedAt).toBe(FIXED_NOW.toISOString());
      expect(res.nextTierUnlocked).toBe(true);
      expect(res.nextTierNumber).toBe(2);
      expect(res.items).toHaveLength(5);
      expect(res.items[0].myAnswer.selectedOptionLabel).toBe('Opt 1 (1)');
      expect(res.items[0].partnerAnswer.selectedOptionKey).toBe('OPT_1');
    });
  });
});
