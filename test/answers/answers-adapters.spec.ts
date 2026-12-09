import { Queue } from 'bullmq';
import { GetTierRevelationUseCase } from '../../src/modules/answers/application/use-cases/get-tier-revelation.use-case';
import { SubmitAnswerUseCase } from '../../src/modules/answers/application/use-cases/submit-answer.use-case';
import {
  AnswerJourneyNotFoundError,
  AnswerQuestionNotFoundError,
  AnswerTierNotFoundError,
  QuestionAlreadyAnsweredError,
} from '../../src/modules/answers/domain/errors/answers.errors';
import { BullMqSummaryJobProducer } from '../../src/modules/answers/infrastructure/adapters/bullmq-summary-job.producer';
import { PrismaAnswersUnitOfWork } from '../../src/modules/answers/infrastructure/prisma/prisma-answers-unit-of-work';
import { PrismaAnswersRepository } from '../../src/modules/answers/infrastructure/prisma/prisma-answers.repository';
import { AnswersController } from '../../src/modules/answers/presentation/controllers/answers.controller';
import { UnauthorizedDomainError } from '../../src/shared/domain/domain-error';
import { PiiRedactingLogger } from '../../src/shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { JOB_NAMES } from '../../src/shared/infrastructure/queues/queue-names';
import { InMemoryAnswersPrismaMock } from './in-memory-answers-prisma';

describe('Answers Infrastructure Adapters & Controller Edge Cases', () => {
  const FIXED_NOW = new Date('2026-11-28T12:00:00.000Z');
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const MATCH_ID = '77777777-7777-4777-8777-777777777777';
  const JOURNEY_ID = '44444444-4444-4444-8444-444444444444';
  const QUESTION_ID = '55555555-5555-4555-8555-555555555555';

  it('AnswersController throws UnauthorizedDomainError when CurrentUser is undefined', async () => {
    const controller = new AnswersController(
      {} as SubmitAnswerUseCase,
      {} as GetTierRevelationUseCase,
    );

    await expect(
      controller.submitAnswer(undefined, JOURNEY_ID, 1, QUESTION_ID, {}),
    ).rejects.toThrow(UnauthorizedDomainError);

    await expect(controller.getTierRevelation(undefined, JOURNEY_ID, 1)).rejects.toThrow(
      UnauthorizedDomainError,
    );
  });

  it('BullMqSummaryJobProducer enqueues summary.generate job and logs safely on failure', async () => {
    const addMock = jest.fn().mockResolvedValue({ id: 'job-1' });
    const logMock = jest.fn();
    const errorMock = jest.fn();

    const producer = new BullMqSummaryJobProducer(
      { add: addMock } as unknown as Queue,
      { log: logMock, error: errorMock } as unknown as PiiRedactingLogger,
    );

    await producer.enqueueGenerateTierSummary({
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      tierProgressId: 'tier-1',
      summaryId: 'sum-1',
      correlationId: 'req-abc',
    });

    expect(addMock).toHaveBeenCalledWith(
      JOB_NAMES.GENERATE_TIER_SUMMARY,
      {
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: 'tier-1',
        summaryId: 'sum-1',
        correlationId: 'req-abc',
      },
      expect.objectContaining({
        jobId: `summary__${JOURNEY_ID}__1`,
      }),
    );
    expect(logMock).toHaveBeenCalled();

    addMock.mockRejectedValueOnce(new Error('Redis down'));
    await expect(
      producer.enqueueGenerateTierSummary({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: 'tier-1',
        summaryId: 'sum-1',
      }),
    ).resolves.not.toThrow();
    expect(errorMock).toHaveBeenCalled();

    addMock.mockRejectedValueOnce('string-failure');
    await expect(
      producer.enqueueGenerateTierSummary({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: 'tier-1',
        summaryId: 'sum-1',
      }),
    ).resolves.not.toThrow();
  });

  it('PrismaAnswersRepository & PrismaAnswersUnitOfWork handle missing rows, P2002, and WITH_FAITH consent states', async () => {
    const prismaMock = new InMemoryAnswersPrismaMock();
    prismaMock.seedPublishedQuestions([1, 2], 5);

    const repo = new PrismaAnswersRepository(prismaMock as unknown as PrismaService);
    const uow = new PrismaAnswersUnitOfWork(prismaMock as unknown as PrismaService);

    expect(await repo.findTierRevelationLookup(JOURNEY_ID, 1)).toBeNull();
    await expect(
      uow.submitAnswerInTransaction({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        journeyQuestionId: QUESTION_ID,
        authorUserId: USER_A,
        answerId: 'ans-0',
        summaryId: 'sum-0',
        selectedOptionKey: 'OPTION_1',
        textResponse: null,
        submittedAt: FIXED_NOW,
      }),
    ).rejects.toThrow(AnswerJourneyNotFoundError);

    prismaMock.users.set(USER_A, {
      id: USER_A,
      email: 'a@oanyeh.local',
      birthDate: new Date('1995-01-01T00:00:00.000Z'),
      role: 'USER',
      status: 'ACTIVE',
    });
    prismaMock.users.set(USER_B, {
      id: USER_B,
      email: 'b@oanyeh.local',
      birthDate: new Date('1995-01-01T00:00:00.000Z'),
      role: 'USER',
      status: 'ACTIVE',
    });
    prismaMock.profiles.set(USER_A, {
      userId: USER_A,
      displayName: 'Sarah',
      bio: null,
      city: 'Paris',
      countryCode: 'FR',
      latitude: null,
      longitude: null,
      searchRadiusKm: null,
      avatarUrl: null,
      gender: 'WOMAN',
      seekingGenders: [],
      relationshipMode: 'DATING',
      faithPreference: 'WITH_FAITH',
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY'],
      ageRangeMin: 20,
      ageRangeMax: 40,
      isDiscoverable: true,
    });
    prismaMock.profiles.set(USER_B, {
      userId: USER_B,
      displayName: 'David',
      bio: null,
      city: 'Paris',
      countryCode: 'FR',
      latitude: null,
      longitude: null,
      searchRadiusKm: null,
      avatarUrl: null,
      gender: 'MAN',
      seekingGenders: [],
      relationshipMode: 'DATING',
      faithPreference: 'WITH_FAITH',
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY'],
      ageRangeMin: 20,
      ageRangeMax: 40,
      isDiscoverable: true,
    });
    prismaMock.consents.push(
      {
        id: 'c-a',
        userId: USER_A,
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        grantedAt: FIXED_NOW,
        revokedAt: null,
      },
      {
        id: 'c-b',
        userId: USER_B,
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        grantedAt: FIXED_NOW,
        revokedAt: null,
      },
    );

    const q1 = Array.from(prismaMock.questions.values()).find((q) => q.tierNumber === 1)!;
    await prismaMock.duoJourney.create({
      data: {
        id: JOURNEY_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        mode: 'DATING',
        faithMode: 'WITH_FAITH',
        status: 'ACTIVE',
        currentTierNumber: 1,
        totalTiers: 2,
        startedAt: FIXED_NOW,
        completedAt: null,
        tiers: {
          create: [
            {
              id: 'tier-1-id',
              tierNumber: 1,
              status: 'IN_PROGRESS',
              questionsCount: 5,
              unlockedAt: FIXED_NOW,
              completedAt: null,
              questions: {
                create: [
                  {
                    id: QUESTION_ID,
                    questionId: q1.id,
                    orderIndex: 1,
                  },
                ],
              },
            },
          ],
        },
      },
    });

    const missingTierLookup = await repo.findTierRevelationLookup(JOURNEY_ID, 2);
    expect(missingTierLookup?.tier).toBeNull();

    const tier1Lookup = await repo.findTierRevelationLookup(JOURNEY_ID, 1);
    expect(tier1Lookup?.participantAState?.hasActiveFaithConsent).toBe(true);
    expect(tier1Lookup?.participantBState?.hasActiveFaithConsent).toBe(true);

    await expect(
      uow.submitAnswerInTransaction({
        journeyId: JOURNEY_ID,
        tierNumber: 2,
        journeyQuestionId: QUESTION_ID,
        authorUserId: USER_A,
        answerId: 'ans-missing-tier',
        summaryId: 'sum-1',
        selectedOptionKey: 'OPTION_1',
        textResponse: null,
        submittedAt: FIXED_NOW,
      }),
    ).rejects.toThrow(AnswerTierNotFoundError);

    await expect(
      uow.submitAnswerInTransaction({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        journeyQuestionId: '99999999-9999-4999-8999-999999999999',
        authorUserId: USER_A,
        answerId: 'ans-missing-q',
        summaryId: 'sum-1',
        selectedOptionKey: 'OPTION_1',
        textResponse: null,
        submittedAt: FIXED_NOW,
      }),
    ).rejects.toThrow(AnswerQuestionNotFoundError);

    prismaMock.simulateP2002OnNextAnswerCreate = true;
    await expect(
      uow.submitAnswerInTransaction({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        journeyQuestionId: QUESTION_ID,
        authorUserId: USER_A,
        answerId: 'ans-p2002',
        summaryId: 'sum-1',
        selectedOptionKey: 'OPTION_1',
        textResponse: null,
        submittedAt: FIXED_NOW,
      }),
    ).rejects.toThrow(QuestionAlreadyAnsweredError);
  });
});
