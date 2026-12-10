import { GenerateTierSummaryUseCase } from '../../src/modules/summary/application/use-cases/generate-tier-summary.use-case';
import { GetTierSummaryUseCase } from '../../src/modules/summary/application/use-cases/get-tier-summary.use-case';
import {
  SummaryGenerationSourceBundle,
  SummaryLookupData,
  TierSummaryRecord,
} from '../../src/modules/summary/domain/entities/summary-types';
import {
  SummaryJourneyNotFoundError,
  SummaryParticipantForbiddenError,
  SummaryTierNotFoundError,
  SummaryTierNotRevealedError,
} from '../../src/modules/summary/domain/errors/summary.errors';
import { SummaryValidationError } from '../../src/modules/summary/domain/errors/summary.errors';
import { IAiSummaryPort } from '../../src/modules/summary/domain/ports/ai-summary.port';
import { ISummaryRepository } from '../../src/modules/summary/domain/ports/summary-repository.port';
import { ConvergencePercentage } from '../../src/modules/summary/domain/value-objects/summary-values.vo';
import { HeuristicSummaryAdapter } from '../../src/modules/summary/infrastructure/adapters/heuristic-summary.adapter';
import { ValidationDomainError } from '../../src/shared/domain/domain-error';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { SUMMARY_READY_EVENT, SummaryReadyEvent } from '../../src/shared/events/summary.events';

const JOURNEY_ID = '11111111-1111-4111-8111-111111111111';
const TIER_PROGRESS_ID = '22222222-2222-4222-8222-222222222222';
const SUMMARY_ID = '33333333-3333-4333-8333-333333333333';
const PARTICIPANT_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PARTICIPANT_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const STRANGER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const QUESTION_1_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function buildBaseBundle(
  overrides: Partial<SummaryGenerationSourceBundle> = {},
): SummaryGenerationSourceBundle {
  return {
    journey: {
      id: JOURNEY_ID,
      participantAId: PARTICIPANT_A_ID,
      participantBId: PARTICIPANT_B_ID,
      faithMode: 'WITHOUT_FAITH',
      status: 'ACTIVE',
      totalTiers: 5,
    },
    tier: {
      id: TIER_PROGRESS_ID,
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      status: 'COMPLETED',
      questionsCount: 5,
      completedAt: new Date('2026-11-28T10:00:00.000Z'),
    },
    summary: {
      id: SUMMARY_ID,
      tierProgressId: TIER_PROGRESS_ID,
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      status: 'PENDING',
      source: 'HEURISTIC_FALLBACK',
      headline: null,
      summaryText: null,
      sharedPoints: [],
      topicsToExplore: [],
      suggestedIcebreakers: [],
      convergencePercentage: null,
      failureReason: null,
      generatedAt: null,
    },
    questions: [
      {
        journeyQuestionId: QUESTION_1_ID,
        orderIndex: 1,
        category: 'VALUES',
        questionType: 'SINGLE_CHOICE',
        variants: [
          {
            faithMode: 'WITHOUT_FAITH',
            promptText: 'Quelle est votre valeur principale ?',
            options: [{ optionKey: 'HONESTY', label: 'Honnêteté', orderIndex: 1 }],
          },
        ],
      },
    ],
    answers: [
      {
        journeyQuestionId: QUESTION_1_ID,
        authorUserId: PARTICIPANT_A_ID,
        selectedOptionKey: 'HONESTY',
        textResponse: null,
      },
      {
        journeyQuestionId: QUESTION_1_ID,
        authorUserId: PARTICIPANT_B_ID,
        selectedOptionKey: 'HONESTY',
        textResponse: null,
      },
    ],
    participantAConsent: true,
    participantBConsent: true,
    ...overrides,
  };
}

describe('Summary Use Cases', () => {
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');
  const clock: IClock = {
    now: () => new Date(fixedNow.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };
  const idGenerator: IIdGenerator = {
    nextUuid: () => SUMMARY_ID,
  };

  let repoMock: jest.Mocked<ISummaryRepository>;
  let eventBusMock: jest.Mocked<IDomainEventBus>;
  let heuristicAdapter: HeuristicSummaryAdapter;

  beforeEach(() => {
    repoMock = {
      findTierSummaryLookup: jest.fn(),
      findGenerationBundle: jest.fn(),
      saveReadySummary: jest.fn(async (input) => ({
        id: input.summaryId,
        tierProgressId: input.tierProgressId,
        journeyId: input.journeyId,
        tierNumber: input.tierNumber,
        status: 'READY' as const,
        source: input.source,
        headline: input.headline,
        summaryText: input.summaryText,
        sharedPoints: input.sharedPoints,
        topicsToExplore: input.topicsToExplore,
        suggestedIcebreakers: input.suggestedIcebreakers,
        convergencePercentage: input.convergencePercentage,
        failureReason: null,
        generatedAt: input.generatedAt,
      })),
      saveFailedSummary: jest.fn(async (input) => ({
        id: input.summaryId,
        tierProgressId: input.tierProgressId,
        journeyId: input.journeyId,
        tierNumber: input.tierNumber,
        status: 'FAILED' as const,
        source: input.source,
        headline: null,
        summaryText: null,
        sharedPoints: [],
        topicsToExplore: [],
        suggestedIcebreakers: [],
        convergencePercentage: null,
        failureReason: input.failureReason,
        generatedAt: null,
      })),
    };

    eventBusMock = {
      publish: jest.fn().mockResolvedValue(undefined),
      publishAll: jest.fn().mockResolvedValue(undefined),
    };

    heuristicAdapter = new HeuristicSummaryAdapter();
  });

  describe('GetTierSummaryUseCase', () => {
    it('throws ValidationDomainError for invalid tierNumber', async () => {
      const useCase = new GetTierSummaryUseCase(repoMock);
      await expect(
        useCase.execute({ userId: PARTICIPANT_A_ID, journeyId: JOURNEY_ID, tierNumber: 0 }),
      ).rejects.toThrow(ValidationDomainError);
      await expect(
        useCase.execute({ userId: PARTICIPANT_A_ID, journeyId: JOURNEY_ID, tierNumber: 31 }),
      ).rejects.toThrow(ValidationDomainError);
    });

    it('throws SummaryJourneyNotFoundError when journey does not exist', async () => {
      repoMock.findTierSummaryLookup.mockResolvedValue(null);
      const useCase = new GetTierSummaryUseCase(repoMock);

      await expect(
        useCase.execute({ userId: PARTICIPANT_A_ID, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(SummaryJourneyNotFoundError);
    });

    it('throws SummaryParticipantForbiddenError (403 FORBIDDEN) for non-participant', async () => {
      const lookup: SummaryLookupData = {
        journey: buildBaseBundle().journey,
        tier: buildBaseBundle().tier,
        summary: null,
      };
      repoMock.findTierSummaryLookup.mockResolvedValue(lookup);
      const useCase = new GetTierSummaryUseCase(repoMock);

      await expect(
        useCase.execute({ userId: STRANGER_ID, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(SummaryParticipantForbiddenError);
    });

    it('throws SummaryTierNotFoundError when tier progress row is missing', async () => {
      repoMock.findTierSummaryLookup.mockResolvedValue({
        journey: buildBaseBundle().journey,
        tier: null,
        summary: null,
      });
      const useCase = new GetTierSummaryUseCase(repoMock);

      await expect(
        useCase.execute({ userId: PARTICIPANT_A_ID, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(SummaryTierNotFoundError);
    });

    it('throws SummaryTierNotRevealedError (403 TIER_NOT_REVEALED) when tier is IN_PROGRESS or LOCKED (R1)', async () => {
      repoMock.findTierSummaryLookup.mockResolvedValue({
        journey: buildBaseBundle().journey,
        tier: { ...buildBaseBundle().tier, status: 'IN_PROGRESS', completedAt: null },
        summary: null,
      });
      const useCase = new GetTierSummaryUseCase(repoMock);

      await expect(
        useCase.execute({ userId: PARTICIPANT_A_ID, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(SummaryTierNotRevealedError);
    });

    it('returns default PENDING response when tier is COMPLETED and TierSummary row is null', async () => {
      repoMock.findTierSummaryLookup.mockResolvedValue({
        journey: buildBaseBundle().journey,
        tier: buildBaseBundle().tier,
        summary: null,
      });
      const useCase = new GetTierSummaryUseCase(repoMock);

      const result = await useCase.execute({
        userId: ` ${PARTICIPANT_A_ID.toUpperCase()} `,
        journeyId: ` ${JOURNEY_ID.toUpperCase()} `,
        tierNumber: 1,
      });

      expect(repoMock.findTierSummaryLookup).toHaveBeenCalledWith(JOURNEY_ID, 1);
      expect(result).toEqual({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        status: 'PENDING',
        source: 'HEURISTIC_FALLBACK',
        headline: null,
        summaryText: null,
        sharedPoints: [],
        topicsToExplore: [],
        suggestedIcebreakers: [],
        convergencePercentage: null,
        generatedAt: null,
      });
    });

    it('returns READY summary with convergencePercentage and ISO generatedAt', async () => {
      const readySummary: TierSummaryRecord = {
        id: SUMMARY_ID,
        tierProgressId: TIER_PROGRESS_ID,
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        status: 'READY' as const,
        source: 'AI_EXTERNAL',
        headline: 'Beaucoup en commun',
        summaryText: 'Vous valorisez le dialogue.',
        sharedPoints: ['Dialogue'],
        topicsToExplore: ['Projets'],
        suggestedIcebreakers: ['Quelle est votre vision ?'],
        convergencePercentage: 84,
        failureReason: null,
        generatedAt: fixedNow,
      };
      repoMock.findTierSummaryLookup.mockResolvedValue({
        journey: buildBaseBundle().journey,
        tier: buildBaseBundle().tier,
        summary: readySummary,
      });
      const useCase = new GetTierSummaryUseCase(repoMock);

      const result = await useCase.execute({
        userId: PARTICIPANT_B_ID,
        journeyId: JOURNEY_ID,
        tierNumber: 1,
      });

      expect(result.status).toBe('READY');
      expect(result.convergencePercentage).toBe(84);
      expect(result.generatedAt).toBe('2026-11-28T12:00:00.000Z');
    });
  });

  describe('GenerateTierSummaryUseCase', () => {
    it('skips generation when bundle is missing or tier is not COMPLETED', async () => {
      repoMock.findGenerationBundle.mockResolvedValueOnce(null);
      const useCase = new GenerateTierSummaryUseCase(
        repoMock,
        heuristicAdapter,
        heuristicAdapter,
        eventBusMock,
        clock,
        idGenerator,
      );

      const missing = await useCase.execute({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_PROGRESS_ID,
        summaryId: SUMMARY_ID,
      });
      expect(missing.summary).toBeNull();

      repoMock.findGenerationBundle.mockResolvedValueOnce(
        buildBaseBundle({
          tier: { ...buildBaseBundle().tier, status: 'IN_PROGRESS', completedAt: null },
        }),
      );
      const incomplete = await useCase.execute({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_PROGRESS_ID,
        summaryId: SUMMARY_ID,
      });
      expect(incomplete.summary).toBeNull();
      expect(repoMock.saveReadySummary).not.toHaveBeenCalled();
    });

    it('is idempotent when TierSummary is already READY with convergencePercentage', async () => {
      const existingReady: TierSummaryRecord = {
        id: SUMMARY_ID,
        tierProgressId: TIER_PROGRESS_ID,
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        status: 'READY' as const,
        source: 'HEURISTIC_FALLBACK',
        headline: 'Repères partagés',
        summaryText: 'Résumé existant.',
        sharedPoints: ['Dialogue'],
        topicsToExplore: ['Valeurs'],
        suggestedIcebreakers: ['Question ?'],
        convergencePercentage: 70,
        failureReason: null,
        generatedAt: fixedNow,
      };
      repoMock.findGenerationBundle.mockResolvedValue(buildBaseBundle({ summary: existingReady }));
      const useCase = new GenerateTierSummaryUseCase(
        repoMock,
        heuristicAdapter,
        heuristicAdapter,
        eventBusMock,
        clock,
        idGenerator,
      );

      const outcome = await useCase.execute({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_PROGRESS_ID,
        summaryId: SUMMARY_ID,
      });

      expect(outcome.alreadyReady).toBe(true);
      expect(outcome.summary).toEqual(existingReady);
      expect(repoMock.saveReadySummary).not.toHaveBeenCalled();
      expect(eventBusMock.publish).not.toHaveBeenCalled();
    });

    it('uses external AI adapter when both participants consented and emits SummaryReadyEvent without PII', async () => {
      repoMock.findGenerationBundle.mockResolvedValue(buildBaseBundle());
      const externalAiMock: IAiSummaryPort = {
        source: 'AI_EXTERNAL',
        generateSummary: jest.fn().mockResolvedValue({
          headline: 'Des repères alignés',
          summaryText: 'Vous partagez un attachement sincère à la transparence.',
          sharedPoints: ['Transparence'],
          topicsToExplore: ['Communication'],
          suggestedIcebreakers: ['Comment cultivez-vous la confiance au quotidien ?'],
          convergencePercentage: 90,
        }),
      };

      const useCase = new GenerateTierSummaryUseCase(
        repoMock,
        externalAiMock,
        heuristicAdapter,
        eventBusMock,
        clock,
        idGenerator,
      );

      const outcome = await useCase.execute({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_PROGRESS_ID,
        summaryId: SUMMARY_ID,
        correlationId: 'corr-123',
      });

      expect(externalAiMock.generateSummary).toHaveBeenCalledTimes(1);
      const passedPayload = (externalAiMock.generateSummary as jest.Mock).mock.calls[0][0];
      expect(JSON.stringify(passedPayload)).not.toContain(PARTICIPANT_A_ID);
      expect(JSON.stringify(passedPayload)).not.toContain(PARTICIPANT_B_ID);

      expect(outcome.usedFallback).toBe(false);
      expect(outcome.summary?.status).toBe('READY');
      expect(outcome.summary?.source).toBe('AI_EXTERNAL');
      expect(outcome.summary?.convergencePercentage).toBe(90);

      expect(eventBusMock.publish).toHaveBeenCalledTimes(1);
      const event = eventBusMock.publish.mock.calls[0][0] as SummaryReadyEvent;
      expect(event.eventName).toBe(SUMMARY_READY_EVENT);
      expect(event.correlationId).toBe('corr-123');
      expect(event.payload).toEqual({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        participantAId: PARTICIPANT_A_ID,
        participantBId: PARTICIPANT_B_ID,
        summaryStatus: 'READY',
        readyAt: fixedNow,
      });
    });

    it('forces HeuristicSummaryAdapter when at least one participant lacks AI_SUMMARY_PROCESSING consent', async () => {
      repoMock.findGenerationBundle.mockResolvedValue(
        buildBaseBundle({ participantBConsent: false }),
      );
      const externalAiMock: IAiSummaryPort = {
        source: 'AI_EXTERNAL',
        generateSummary: jest.fn(),
      };

      const useCase = new GenerateTierSummaryUseCase(
        repoMock,
        externalAiMock,
        heuristicAdapter,
        eventBusMock,
        clock,
        idGenerator,
      );

      const outcome = await useCase.execute({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_PROGRESS_ID,
        summaryId: SUMMARY_ID,
      });

      expect(externalAiMock.generateSummary).not.toHaveBeenCalled();
      expect(outcome.usedFallback).toBe(true);
      expect(outcome.fallbackReason).toBe('AI_SUMMARY_PROCESSING_CONSENT_MISSING');
      expect(outcome.summary?.source).toBe('HEURISTIC_FALLBACK');
      expect(outcome.summary?.status).toBe('READY');
      expect(outcome.summary?.convergencePercentage).toEqual(expect.any(Number));
    });

    it('falls back to HeuristicSummaryAdapter when external AI emits a forbidden moral term (R5)', async () => {
      repoMock.findGenerationBundle.mockResolvedValue(buildBaseBundle());
      const judgmentalAiMock: IAiSummaryPort = {
        source: 'AI_EXTERNAL',
        generateSummary: jest.fn().mockResolvedValue({
          headline: 'Verdict : duo incompatible',
          summaryText: 'Ceci est un mauvais choix.',
          sharedPoints: [],
          topicsToExplore: ['Valeurs'],
          suggestedIcebreakers: ['Question ?'],
          convergencePercentage: 10,
        }),
      };

      const useCase = new GenerateTierSummaryUseCase(
        repoMock,
        judgmentalAiMock,
        heuristicAdapter,
        eventBusMock,
        clock,
        idGenerator,
      );

      const outcome = await useCase.execute({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_PROGRESS_ID,
        summaryId: SUMMARY_ID,
      });

      expect(outcome.usedFallback).toBe(true);
      expect(outcome.summary?.source).toBe('HEURISTIC_FALLBACK');
      expect(outcome.summary?.status).toBe('READY');
      expect(outcome.summary?.headline).not.toContain('incompatible');
    });

    it('falls back to HeuristicSummaryAdapter when external AI throws an error', async () => {
      repoMock.findGenerationBundle.mockResolvedValue(buildBaseBundle());
      const failingAiMock: IAiSummaryPort = {
        source: 'AI_EXTERNAL',
        generateSummary: jest.fn().mockRejectedValue(new Error('OpenAI timeout')),
      };

      const useCase = new GenerateTierSummaryUseCase(
        repoMock,
        failingAiMock,
        heuristicAdapter,
        eventBusMock,
        clock,
        idGenerator,
      );

      const outcome = await useCase.execute({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_PROGRESS_ID,
        summaryId: SUMMARY_ID,
      });

      expect(outcome.usedFallback).toBe(true);
      expect(outcome.fallbackReason).toBe('OpenAI timeout');
      expect(outcome.summary?.source).toBe('HEURISTIC_FALLBACK');
      expect(outcome.summary?.status).toBe('READY');
    });

    it('persists FAILED status and emits SummaryReadyEvent(FAILED) when heuristic fails unexpectedly', async () => {
      repoMock.findGenerationBundle.mockResolvedValue(buildBaseBundle({ summary: null }));
      const brokenHeuristic: IAiSummaryPort = {
        source: 'HEURISTIC_FALLBACK',
        generateSummary: jest.fn().mockRejectedValue(new Error('Boom')),
      };

      const useCase = new GenerateTierSummaryUseCase(
        repoMock,
        brokenHeuristic,
        brokenHeuristic,
        eventBusMock,
        clock,
        idGenerator,
      );

      await expect(
        useCase.execute({
          journeyId: JOURNEY_ID,
          tierNumber: 1,
          tierProgressId: TIER_PROGRESS_ID,
          summaryId: '',
        }),
      ).rejects.toThrow('Boom');

      expect(repoMock.saveFailedSummary).toHaveBeenCalledWith({
        summaryId: SUMMARY_ID,
        tierProgressId: TIER_PROGRESS_ID,
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        source: 'HEURISTIC_FALLBACK',
        failureReason: 'Boom',
      });

      const failedEvent = eventBusMock.publish.mock.calls[0][0] as SummaryReadyEvent;
      expect(failedEvent.payload.summaryStatus).toBe('FAILED');
    });

    it('handles non-Error external rejection and guard failure on heuristic fallback', async () => {
      repoMock.findGenerationBundle.mockResolvedValue(buildBaseBundle({ summary: null }));
      const nonErrorAi: IAiSummaryPort = {
        source: 'AI_EXTERNAL',
        generateSummary: jest.fn().mockRejectedValue('non-error-string'),
      };
      const useCase = new GenerateTierSummaryUseCase(
        repoMock,
        nonErrorAi,
        heuristicAdapter,
        eventBusMock,
        clock,
        idGenerator,
      );

      const outcome = await useCase.execute({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_PROGRESS_ID,
        summaryId: SUMMARY_ID,
      });
      expect(outcome.fallbackReason).toBe('AI_PROVIDER_ERROR');

      const invalidHeuristic: IAiSummaryPort = {
        source: 'HEURISTIC_FALLBACK',
        generateSummary: jest.fn().mockResolvedValue({
          headline: '',
          summaryText: '',
          sharedPoints: [],
          topicsToExplore: [],
          suggestedIcebreakers: [],
          convergencePercentage: 50,
        }),
      };
      const failingGuardUseCase = new GenerateTierSummaryUseCase(
        repoMock,
        invalidHeuristic,
        invalidHeuristic,
        eventBusMock,
        clock,
        idGenerator,
      );

      await expect(
        failingGuardUseCase.execute({
          journeyId: JOURNEY_ID,
          tierNumber: 1,
          tierProgressId: TIER_PROGRESS_ID,
          summaryId: SUMMARY_ID,
        }),
      ).rejects.toThrow(SummaryValidationError);
    });

    it('validates ConvergencePercentage VO finite guard', () => {
      expect(() => ConvergencePercentage.create(Number.NaN)).toThrow(ValidationDomainError);
      expect(new SummaryValidationError('test').details).toEqual({});
    });
  });
});
