import { PrismaJourneyProfileReader } from '../../src/modules/journey/infrastructure/prisma/prisma-journey-profile.reader';
import { PrismaJourneyQuestionRepository } from '../../src/modules/journey/infrastructure/prisma/prisma-journey-question.repository';
import { PrismaJourneyUnitOfWork } from '../../src/modules/journey/infrastructure/prisma/prisma-journey-unit-of-work';
import { PrismaJourneyRepository } from '../../src/modules/journey/infrastructure/prisma/prisma-journey.repository';
import { MatchCreatedListener } from '../../src/modules/journey/infrastructure/processors/match-created.listener';
import { JourneyController } from '../../src/modules/journey/presentation/controllers/journey.controller';
import { InitializeJourneyUseCase } from '../../src/modules/journey/application/use-cases/initialize-journey.use-case';
import { ListMyJourneysUseCase } from '../../src/modules/journey/application/use-cases/list-my-journeys.use-case';
import { GetJourneyByMatchUseCase } from '../../src/modules/journey/application/use-cases/get-journey-by-match.use-case';
import { GetJourneyDetailUseCase } from '../../src/modules/journey/application/use-cases/get-journey-detail.use-case';
import { GetTierDetailUseCase } from '../../src/modules/journey/application/use-cases/get-tier-detail.use-case';
import { UnauthorizedDomainError } from '../../src/shared/domain/domain-error';
import { MatchCreatedEvent } from '../../src/shared/events/matching.events';
import { PiiRedactingLogger } from '../../src/shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { InMemoryJourneyPrismaMock } from './in-memory-journey-prisma';

describe('Journey Infrastructure Adapters & Controller Edge Cases', () => {
  const FIXED_NOW = new Date('2026-11-28T12:00:00.000Z');
  const MATCH_ID = '77777777-7777-4777-8777-777777777777';
  const JOURNEY_ID = '44444444-4444-4444-8444-444444444444';
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';

  it('JourneyController throws UnauthorizedDomainError if user is undefined', async () => {
    const controller = new JourneyController(
      {} as ListMyJourneysUseCase,
      {} as GetJourneyByMatchUseCase,
      {} as GetJourneyDetailUseCase,
      {} as GetTierDetailUseCase,
    );

    await expect(controller.listMyJourneys(undefined, {})).rejects.toThrow(UnauthorizedDomainError);
    await expect(controller.getJourneyByMatch(undefined, MATCH_ID)).rejects.toThrow(
      UnauthorizedDomainError,
    );
    await expect(controller.getJourneyDetail(undefined, JOURNEY_ID)).rejects.toThrow(
      UnauthorizedDomainError,
    );
    await expect(controller.getTierDetail(undefined, JOURNEY_ID, 1)).rejects.toThrow(
      UnauthorizedDomainError,
    );
  });

  it('MatchCreatedListener logs non-Error failure values safely without throwing', async () => {
    const warnMock = jest.fn();
    const listener = new MatchCreatedListener(
      {
        execute: jest.fn().mockRejectedValue('non-error-failure'),
      } as unknown as InitializeJourneyUseCase,
      { warn: warnMock } as unknown as PiiRedactingLogger,
    );

    await listener.handleMatchCreated(
      new MatchCreatedEvent({
        matchId: MATCH_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'DATING',
        matchedAt: FIXED_NOW,
      }),
    );

    expect(warnMock).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'journey.initialize_on_match_failed',
        matchId: MATCH_ID,
        error: 'Unknown error',
      }),
      'MatchCreatedListener',
    );
  });

  it('PrismaJourneyProfileReader handles missing records and empty userIds', async () => {
    const prismaMock = new InMemoryJourneyPrismaMock();
    const reader = new PrismaJourneyProfileReader(prismaMock as unknown as PrismaService);

    expect(await reader.findParticipantState(USER_A)).toBeNull();
    expect(await reader.findParticipantStates([])).toEqual(new Map());
    expect(await reader.findMatchById(MATCH_ID)).toBeNull();
  });

  it('PrismaJourneyQuestionRepository filters incomplete variants and handles empty args', async () => {
    const prismaMock = new InMemoryJourneyPrismaMock();
    prismaMock.seedPublishedQuestions([1], 5);
    // Remove WITHOUT_FAITH variant from one question
    const first = Array.from(prismaMock.questions.values())[0];
    first.variants = first.variants.filter((v) => v.faithMode === 'WITH_FAITH');

    const repo = new PrismaJourneyQuestionRepository(prismaMock as unknown as PrismaService);
    expect((await repo.findPublishedQuestionsForTiers([], 5)).size).toBe(0);
    expect((await repo.findPublishedQuestionsForTiers([1], 0)).get(1)).toEqual([]);

    const result = await repo.findPublishedQuestionsForTiers([1], 3);
    expect(result.get(1)).toHaveLength(3);
  });

  it('PrismaJourneyRepository and PrismaJourneyUnitOfWork handle null lookups and concurrent tx idempotency', async () => {
    const prismaMock = new InMemoryJourneyPrismaMock();
    const repo = new PrismaJourneyRepository(prismaMock as unknown as PrismaService);
    const uow = new PrismaJourneyUnitOfWork(prismaMock as unknown as PrismaService);

    expect(await repo.findById(JOURNEY_ID)).toBeNull();
    expect(await repo.findByMatchId(MATCH_ID)).toBeNull();
    expect(await repo.findDetailById(JOURNEY_ID)).toBeNull();
    expect(await repo.findDetailByMatchId(MATCH_ID)).toBeNull();
    expect(await repo.findTierWithQuestionsAndProgress(JOURNEY_ID, 1, USER_A)).toBeNull();

    // Seed journey without tier 3 to test missing tier row branch
    const created = await uow.initializeJourneyForMatch({
      journeyId: JOURNEY_ID,
      matchId: MATCH_ID,
      participantAId: USER_A,
      participantBId: USER_B,
      mode: 'DATING',
      faithMode: 'WITHOUT_FAITH',
      totalTiers: 5,
      startedAt: FIXED_NOW,
      tiers: [
        {
          id: 'tier-1-id',
          tierNumber: 1,
          status: 'IN_PROGRESS',
          questionsCount: 0,
          unlockedAt: FIXED_NOW,
          questions: [],
        },
      ],
    });
    expect(created.id).toBe(JOURNEY_ID);
    expect(await repo.findById(JOURNEY_ID)).not.toBeNull();

    // Re-calling initializeJourneyForMatch hits existing check inside transaction
    const existing = await uow.initializeJourneyForMatch({
      journeyId: '99999999-9999-4999-8999-999999999999',
      matchId: MATCH_ID,
      participantAId: USER_A,
      participantBId: USER_B,
      mode: 'DATING',
      faithMode: 'WITHOUT_FAITH',
      totalTiers: 5,
      startedAt: FIXED_NOW,
      tiers: [],
    });
    expect(existing.id).toBe(JOURNEY_ID);

    const missingTier = await repo.findTierWithQuestionsAndProgress(JOURNEY_ID, 3, USER_A);
    expect(missingTier?.tier).toBeNull();
  });
});
