import { GetJourneyByMatchUseCase } from '../../src/modules/journey/application/use-cases/get-journey-by-match.use-case';
import { GetJourneyDetailUseCase } from '../../src/modules/journey/application/use-cases/get-journey-detail.use-case';
import { GetTierDetailUseCase } from '../../src/modules/journey/application/use-cases/get-tier-detail.use-case';
import { InitializeJourneyUseCase } from '../../src/modules/journey/application/use-cases/initialize-journey.use-case';
import { ListMyJourneysUseCase } from '../../src/modules/journey/application/use-cases/list-my-journeys.use-case';
import { JourneyViewMapper } from '../../src/modules/journey/application/mappers/journey-view.mapper';
import {
  DuoJourneyRecord,
  MatchSummaryRecord,
  ParticipantProfileRecord,
  PublishedQuestionRecord,
  TierDetailPersistenceData,
} from '../../src/modules/journey/domain/entities/journey-types';
import {
  JourneyNotFoundError,
  JourneyParticipantForbiddenError,
  MatchNotActiveForJourneyError,
  MatchNotFoundForJourneyError,
  TierLockedError,
  TierNotFoundError,
} from '../../src/modules/journey/domain/errors/journey.errors';
import { IJourneyProfileReader } from '../../src/modules/journey/domain/ports/journey-profile-reader.port';
import { IJourneyQuestionRepository } from '../../src/modules/journey/domain/ports/journey-question.repository.port';
import {
  IJourneyUnitOfWork,
  InitializeJourneyPersistenceInput,
} from '../../src/modules/journey/domain/ports/journey-unit-of-work.port';
import { IJourneyRepository } from '../../src/modules/journey/domain/ports/journey.repository.port';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';

function buildParticipant(
  userId: string,
  overrides: Partial<ParticipantProfileRecord> = {},
): ParticipantProfileRecord {
  return {
    userId,
    displayName: overrides.displayName ?? 'Sarah',
    bio: overrides.bio ?? 'Bio',
    city: overrides.city ?? 'Paris',
    countryCode: overrides.countryCode ?? 'FR',
    latitude: overrides.latitude !== undefined ? overrides.latitude : 48.8566,
    longitude: overrides.longitude !== undefined ? overrides.longitude : 2.3522,
    avatarUrl: overrides.avatarUrl ?? null,
    birthDate: overrides.birthDate ?? new Date('1995-05-15T00:00:00.000Z'),
    relationshipMode: overrides.relationshipMode ?? 'DATING',
    faithPreference: overrides.faithPreference ?? 'WITH_FAITH',
    intentions: overrides.intentions ?? ['SERIOUS_RELATIONSHIP'],
    values: overrides.values ?? ['HONESTY'],
    hasActiveFaithConsent: overrides.hasActiveFaithConsent ?? true,
  };
}

function buildQuestionsMap(): Map<number, PublishedQuestionRecord[]> {
  const map = new Map<number, PublishedQuestionRecord[]>();
  for (let tier = 1; tier <= 5; tier += 1) {
    const items: PublishedQuestionRecord[] = [];
    for (let i = 1; i <= 10; i += 1) {
      items.push({
        id: `q-${tier}-${i}`,
        code: `T${tier}_Q${i}`,
        tierNumber: tier,
        category: 'VALUES',
        questionType: 'CHOICE_WITH_NOTE',
        variants: [
          {
            id: `vf-${tier}-${i}`,
            faithMode: 'WITH_FAITH',
            promptText: `Question foi ${tier}.${i}`,
            helperText: 'Aide foi',
            options: [
              { optionKey: 'OPT_B', label: 'Option B foi', orderIndex: 2 },
              { optionKey: 'OPT_A', label: 'Option A foi', orderIndex: 1 },
            ],
          },
          {
            id: `vn-${tier}-${i}`,
            faithMode: 'WITHOUT_FAITH',
            promptText: `Question sans foi ${tier}.${i}`,
            helperText: null,
            options: [
              { optionKey: 'OPT_A', label: 'Option A sans foi', orderIndex: 1 },
              { optionKey: 'OPT_B', label: 'Option B sans foi', orderIndex: 2 },
            ],
          },
        ],
      });
    }
    map.set(tier, items);
  }
  return map;
}

describe('Journey Use-Cases', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const STRANGER = '99999999-9999-4999-8999-999999999999';
  const MATCH_ID = '33333333-3333-4333-8333-333333333333';
  const JOURNEY_ID = '44444444-4444-4444-8444-444444444444';
  const FIXED_NOW = new Date('2026-11-28T12:00:00.000Z');

  let seq = 0;
  const idGenerator: IIdGenerator = {
    nextUuid: () => {
      seq += 1;
      return `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
    },
  };
  const clock: IClock = {
    now: () => new Date(FIXED_NOW.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };

  let journeyRepo: jest.Mocked<IJourneyRepository>;
  let questionRepo: jest.Mocked<IJourneyQuestionRepository>;
  let profileReader: jest.Mocked<IJourneyProfileReader>;
  let unitOfWork: jest.Mocked<IJourneyUnitOfWork>;

  const baseJourney: DuoJourneyRecord = {
    id: JOURNEY_ID,
    matchId: MATCH_ID,
    participantAId: USER_A,
    participantBId: USER_B,
    mode: 'DATING',
    faithMode: 'WITH_FAITH',
    status: 'ACTIVE',
    currentTierNumber: 1,
    totalTiers: 5,
    startedAt: FIXED_NOW,
    completedAt: null,
    updatedAt: FIXED_NOW,
  };

  beforeEach(() => {
    seq = 0;
    journeyRepo = {
      findById: jest.fn(),
      findByMatchId: jest.fn(),
      findDetailById: jest.fn(),
      findDetailByMatchId: jest.fn(),
      findJourneysForUser: jest.fn(),
      findTierProgressCounts: jest.fn(),
      findTierWithQuestionsAndProgress: jest.fn(),
      findAdaptiveGenerationContext: jest.fn(),
    };
    questionRepo = {
      findPublishedQuestionsForTiers: jest.fn(),
      saveGeneratedTierQuestions: jest.fn(),
    };
    profileReader = {
      findParticipantState: jest.fn(),
      findParticipantStates: jest.fn(),
      findMatchById: jest.fn(),
    };
    unitOfWork = {
      initializeJourneyForMatch: jest.fn(),
    };
  });

  describe('InitializeJourneyUseCase', () => {
    it('returns existing journey idempotently if already initialized for match', async () => {
      journeyRepo.findByMatchId.mockResolvedValue(baseJourney);
      const useCase = new InitializeJourneyUseCase(
        journeyRepo,
        questionRepo,
        profileReader,
        unitOfWork,
        clock,
        idGenerator,
      );

      const res = await useCase.execute({ matchId: ` ${MATCH_ID.toUpperCase()} ` });
      expect(res).toEqual(baseJourney);
      expect(profileReader.findMatchById).not.toHaveBeenCalled();
      expect(unitOfWork.initializeJourneyForMatch).not.toHaveBeenCalled();
    });

    it('throws MatchNotFoundForJourneyError when match does not exist', async () => {
      journeyRepo.findByMatchId.mockResolvedValue(null);
      profileReader.findMatchById.mockResolvedValue(null);
      const useCase = new InitializeJourneyUseCase(
        journeyRepo,
        questionRepo,
        profileReader,
        unitOfWork,
        clock,
        idGenerator,
      );

      await expect(useCase.execute({ matchId: MATCH_ID })).rejects.toThrow(
        MatchNotFoundForJourneyError,
      );
    });

    it('throws MatchNotActiveForJourneyError when match is not ACTIVE', async () => {
      journeyRepo.findByMatchId.mockResolvedValue(null);
      profileReader.findMatchById.mockResolvedValue({
        id: MATCH_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'DATING',
        status: 'UNMATCHED',
        matchedAt: FIXED_NOW,
      });
      const useCase = new InitializeJourneyUseCase(
        journeyRepo,
        questionRepo,
        profileReader,
        unitOfWork,
        clock,
        idGenerator,
      );

      await expect(useCase.execute({ matchId: MATCH_ID })).rejects.toThrow(
        MatchNotActiveForJourneyError,
      );
    });

    it('initializes 30 tiers (tier 1 IN_PROGRESS with 10 questions, tiers 2..30 LOCKED lazy AI) and WITH_FAITH when both consent', async () => {
      journeyRepo.findByMatchId.mockResolvedValue(null);
      const match: MatchSummaryRecord = {
        id: MATCH_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'DATING',
        status: 'ACTIVE',
        matchedAt: FIXED_NOW,
      };
      profileReader.findMatchById.mockResolvedValue(match);
      profileReader.findParticipantStates.mockResolvedValue(
        new Map([
          [
            USER_A,
            buildParticipant(USER_A, {
              faithPreference: 'WITH_FAITH',
              hasActiveFaithConsent: true,
            }),
          ],
          [
            USER_B,
            buildParticipant(USER_B, {
              faithPreference: 'WITH_FAITH',
              hasActiveFaithConsent: true,
            }),
          ],
        ]),
      );
      questionRepo.findPublishedQuestionsForTiers.mockResolvedValue(buildQuestionsMap());
      unitOfWork.initializeJourneyForMatch.mockImplementation(
        async (input: InitializeJourneyPersistenceInput) => ({
          id: input.journeyId,
          matchId: input.matchId,
          participantAId: input.participantAId,
          participantBId: input.participantBId,
          mode: input.mode,
          faithMode: input.faithMode,
          status: 'ACTIVE',
          currentTierNumber: 1,
          totalTiers: input.totalTiers,
          startedAt: input.startedAt,
          completedAt: null,
          updatedAt: input.startedAt,
        }),
      );

      const useCase = new InitializeJourneyUseCase(
        journeyRepo,
        questionRepo,
        profileReader,
        unitOfWork,
        clock,
        idGenerator,
      );

      const created = await useCase.execute({ matchId: MATCH_ID });
      expect(created.faithMode).toBe('WITH_FAITH');
      expect(created.totalTiers).toBe(30);

      const persistedArg = unitOfWork.initializeJourneyForMatch.mock.calls[0][0];
      expect(persistedArg.tiers).toHaveLength(30);
      expect(persistedArg.tiers[0].status).toBe('IN_PROGRESS');
      expect(persistedArg.tiers[0].unlockedAt).toEqual(FIXED_NOW);
      expect(persistedArg.tiers[0].questionsCount).toBe(10);
      expect(persistedArg.tiers[0].questions).toHaveLength(10);
      expect(persistedArg.tiers[0].questions.map((q) => q.orderIndex)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      ]);
      for (let idx = 1; idx < 30; idx += 1) {
        expect(persistedArg.tiers[idx].status).toBe('LOCKED');
        expect(persistedArg.tiers[idx].unlockedAt).toBeNull();
        expect(persistedArg.tiers[idx].questionsCount).toBe(10);
        expect(persistedArg.tiers[idx].questions).toHaveLength(0);
      }
    });

    it('falls back to WITHOUT_FAITH when one participant lacks consent or prefers WITHOUT_FAITH', async () => {
      journeyRepo.findByMatchId.mockResolvedValue(null);
      profileReader.findMatchById.mockResolvedValue({
        id: MATCH_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'FRIENDSHIP',
        status: 'ACTIVE',
        matchedAt: FIXED_NOW,
      });
      profileReader.findParticipantStates.mockResolvedValue(
        new Map([
          [
            USER_A,
            buildParticipant(USER_A, {
              faithPreference: 'WITH_FAITH',
              hasActiveFaithConsent: true,
            }),
          ],
          [
            USER_B,
            buildParticipant(USER_B, {
              faithPreference: 'WITH_FAITH',
              hasActiveFaithConsent: false,
            }),
          ],
        ]),
      );
      questionRepo.findPublishedQuestionsForTiers.mockResolvedValue(buildQuestionsMap());
      unitOfWork.initializeJourneyForMatch.mockImplementation(
        async (input: InitializeJourneyPersistenceInput) => ({
          id: input.journeyId,
          matchId: input.matchId,
          participantAId: input.participantAId,
          participantBId: input.participantBId,
          mode: input.mode,
          faithMode: input.faithMode,
          status: 'ACTIVE',
          currentTierNumber: 1,
          totalTiers: input.totalTiers,
          startedAt: input.startedAt,
          completedAt: null,
          updatedAt: input.startedAt,
        }),
      );

      const useCase = new InitializeJourneyUseCase(
        journeyRepo,
        questionRepo,
        profileReader,
        unitOfWork,
        clock,
        idGenerator,
      );

      const created = await useCase.execute({ matchId: MATCH_ID });
      expect(created.faithMode).toBe('WITHOUT_FAITH');
      expect(created.mode).toBe('FRIENDSHIP');
    });
  });

  describe('ListMyJourneysUseCase', () => {
    it('lists paginated journeys and resolves partner summary + distanceKm', async () => {
      journeyRepo.findJourneysForUser.mockResolvedValue({
        items: [
          baseJourney,
          {
            ...baseJourney,
            id: '55555555-5555-4555-8555-555555555555',
            participantAId: STRANGER,
            participantBId: USER_A,
            completedAt: FIXED_NOW,
            status: 'COMPLETED',
          },
        ],
        total: 2,
      });
      profileReader.findParticipantStates.mockResolvedValue(
        new Map([
          [USER_A, buildParticipant(USER_A, { latitude: 48.8566, longitude: 2.3522 })],
          [
            USER_B,
            buildParticipant(USER_B, {
              displayName: 'David',
              birthDate: new Date('1995-11-30T00:00:00.000Z'),
              latitude: 45.764,
              longitude: 4.8357,
            }),
          ],
        ]),
      );

      const useCase = new ListMyJourneysUseCase(journeyRepo, profileReader, clock);
      const output = await useCase.execute({
        userId: ` ${USER_A.toUpperCase()} `,
        page: 1,
        limit: 10,
      });

      expect(output.items).toHaveLength(2);
      expect(output.items[0].partner.displayName).toBe('David');
      expect(output.items[0].partner.age).toBe(30);
      expect(output.items[0].partner.distanceKm).toBeGreaterThan(300);
      expect(output.items[0].completedAt).toBeNull();
      expect(output.items[1].partner.displayName).toBe('Utilisateur'); // missing partner profile fallback
      expect(output.items[1].completedAt).toBe(FIXED_NOW.toISOString());
      expect(output.pagination).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
    });

    it('handles missing caller profile gracefully', async () => {
      journeyRepo.findJourneysForUser.mockResolvedValue({
        items: [baseJourney],
        total: 1,
      });
      profileReader.findParticipantStates.mockResolvedValue(
        new Map([
          [
            USER_B,
            buildParticipant(USER_B, {
              displayName: 'David',
              birthDate: new Date('1995-12-15T00:00:00.000Z'),
            }),
          ],
        ]),
      );

      const useCase = new ListMyJourneysUseCase(journeyRepo, profileReader, clock);
      const output = await useCase.execute({ userId: USER_A });
      expect(output.items[0].partner.distanceKm).toBeNull();
      expect(output.items[0].partner.age).toBe(30);
    });
  });

  describe('GetJourneyByMatchUseCase', () => {
    it('lazily initializes journey when active match has no journey yet', async () => {
      journeyRepo.findDetailByMatchId.mockResolvedValueOnce(null).mockResolvedValueOnce({
        journey: baseJourney,
        tiers: [1, 2, 3, 4, 5].map((n) => ({
          id: `tier-${n}`,
          journeyId: JOURNEY_ID,
          tierNumber: n,
          status: n === 1 ? 'IN_PROGRESS' : 'LOCKED',
          questionsCount: 5,
          unlockedAt: n === 1 ? FIXED_NOW : null,
          completedAt: null,
        })),
      });
      profileReader.findMatchById.mockResolvedValue({
        id: MATCH_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'DATING',
        status: 'ACTIVE',
        matchedAt: FIXED_NOW,
      });
      profileReader.findParticipantStates.mockResolvedValue(
        new Map([
          [USER_A, buildParticipant(USER_A)],
          [
            USER_B,
            buildParticipant(USER_B, { displayName: 'David', latitude: null, longitude: null }),
          ],
        ]),
      );
      journeyRepo.findTierProgressCounts.mockResolvedValue([
        { tierNumber: 1, myAnsweredCount: 2, partnerAnsweredCount: 1 },
      ]);

      const initUseCase = {
        execute: jest.fn().mockResolvedValue(baseJourney),
      } as unknown as InitializeJourneyUseCase;

      const useCase = new GetJourneyByMatchUseCase(journeyRepo, profileReader, initUseCase, clock);
      const res = await useCase.execute({ userId: USER_A, matchId: MATCH_ID });

      expect(initUseCase.execute).toHaveBeenCalledWith({ matchId: MATCH_ID });
      expect(res.journeyId).toBe(JOURNEY_ID);
      expect(res.partner.distanceKm).toBeNull();
      expect(res.tiers).toHaveLength(5);
      expect(res.tiers[0].myAnsweredCount).toBe(2);
      expect(res.tiers[0].partnerAnsweredCount).toBe(1);
    });

    it('rejects non-participant before lazy initialization with 403 FORBIDDEN', async () => {
      journeyRepo.findDetailByMatchId.mockResolvedValue(null);
      profileReader.findMatchById.mockResolvedValue({
        id: MATCH_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'DATING',
        status: 'ACTIVE',
        matchedAt: FIXED_NOW,
      });
      const initUseCase = { execute: jest.fn() } as unknown as InitializeJourneyUseCase;
      const useCase = new GetJourneyByMatchUseCase(journeyRepo, profileReader, initUseCase, clock);

      await expect(useCase.execute({ userId: STRANGER, matchId: MATCH_ID })).rejects.toThrow(
        JourneyParticipantForbiddenError,
      );
      expect(initUseCase.execute).not.toHaveBeenCalled();
    });

    it('throws MatchNotFoundForJourneyError if match does not exist', async () => {
      journeyRepo.findDetailByMatchId.mockResolvedValue(null);
      profileReader.findMatchById.mockResolvedValue(null);
      const initUseCase = { execute: jest.fn() } as unknown as InitializeJourneyUseCase;
      const useCase = new GetJourneyByMatchUseCase(journeyRepo, profileReader, initUseCase, clock);

      await expect(useCase.execute({ userId: USER_A, matchId: MATCH_ID })).rejects.toThrow(
        MatchNotFoundForJourneyError,
      );
    });

    it('throws JourneyNotFoundError if match is closed and has no journey', async () => {
      journeyRepo.findDetailByMatchId.mockResolvedValue(null);
      profileReader.findMatchById.mockResolvedValue({
        id: MATCH_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'DATING',
        status: 'BLOCKED',
        matchedAt: FIXED_NOW,
      });
      const initUseCase = { execute: jest.fn() } as unknown as InitializeJourneyUseCase;
      const useCase = new GetJourneyByMatchUseCase(journeyRepo, profileReader, initUseCase, clock);

      await expect(useCase.execute({ userId: USER_A, matchId: MATCH_ID })).rejects.toThrow(
        JourneyNotFoundError,
      );
    });

    it('throws JourneyNotFoundError if reload after initialization still returns null', async () => {
      journeyRepo.findDetailByMatchId.mockResolvedValue(null);
      profileReader.findMatchById.mockResolvedValue({
        id: MATCH_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'DATING',
        status: 'ACTIVE',
        matchedAt: FIXED_NOW,
      });
      const initUseCase = {
        execute: jest.fn().mockResolvedValue(baseJourney),
      } as unknown as InitializeJourneyUseCase;
      const useCase = new GetJourneyByMatchUseCase(journeyRepo, profileReader, initUseCase, clock);

      await expect(useCase.execute({ userId: USER_A, matchId: MATCH_ID })).rejects.toThrow(
        JourneyNotFoundError,
      );
    });

    it('handles missing profiles in GetJourneyByMatchUseCase', async () => {
      journeyRepo.findDetailByMatchId.mockResolvedValue({
        journey: baseJourney,
        tiers: [],
      });
      profileReader.findParticipantStates.mockResolvedValue(new Map());
      journeyRepo.findTierProgressCounts.mockResolvedValue([]);
      const initUseCase = { execute: jest.fn() } as unknown as InitializeJourneyUseCase;
      const useCase = new GetJourneyByMatchUseCase(journeyRepo, profileReader, initUseCase, clock);

      const res = await useCase.execute({ userId: USER_A, matchId: MATCH_ID });
      expect(res.partner.displayName).toBe('Utilisateur');
      expect(res.completedAt).toBeNull();
    });
  });

  describe('GetJourneyDetailUseCase', () => {
    it('throws JourneyNotFoundError when journey does not exist', async () => {
      journeyRepo.findDetailById.mockResolvedValue(null);
      const useCase = new GetJourneyDetailUseCase(journeyRepo, profileReader, clock);
      await expect(useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID })).rejects.toThrow(
        JourneyNotFoundError,
      );
    });

    it('throws JourneyParticipantForbiddenError for non-participant', async () => {
      journeyRepo.findDetailById.mockResolvedValue({ journey: baseJourney, tiers: [] });
      const useCase = new GetJourneyDetailUseCase(journeyRepo, profileReader, clock);
      await expect(useCase.execute({ userId: STRANGER, journeyId: JOURNEY_ID })).rejects.toThrow(
        JourneyParticipantForbiddenError,
      );
    });

    it('returns journey detail with sorted tier badges', async () => {
      journeyRepo.findDetailById.mockResolvedValue({
        journey: { ...baseJourney, completedAt: FIXED_NOW, status: 'COMPLETED' },
        tiers: [
          {
            id: 't2',
            journeyId: JOURNEY_ID,
            tierNumber: 2,
            status: 'LOCKED',
            questionsCount: 5,
            unlockedAt: null,
            completedAt: null,
          },
          {
            id: 't1',
            journeyId: JOURNEY_ID,
            tierNumber: 1,
            status: 'COMPLETED',
            questionsCount: 5,
            unlockedAt: FIXED_NOW,
            completedAt: FIXED_NOW,
          },
        ],
      });
      profileReader.findParticipantStates.mockResolvedValue(new Map());
      journeyRepo.findTierProgressCounts.mockResolvedValue([
        { tierNumber: 1, myAnsweredCount: 5, partnerAnsweredCount: 5 },
      ]);

      const useCase = new GetJourneyDetailUseCase(journeyRepo, profileReader, clock);
      const res = await useCase.execute({ userId: USER_B, journeyId: JOURNEY_ID });

      expect(res.tiers.map((t) => t.tierNumber)).toEqual([1, 2]);
      expect(res.tiers[0].isRevealed).toBe(true);
      expect(res.tiers[1].isRevealed).toBe(false);
      expect(res.tiers[1].myAnsweredCount).toBe(0);
      expect(res.completedAt).toBe(FIXED_NOW.toISOString());
      expect(res.partner.displayName).toBe('Utilisateur');
    });
  });

  describe('GetTierDetailUseCase', () => {
    function makeTierPersistenceData(
      overrides: Partial<TierDetailPersistenceData> = {},
    ): TierDetailPersistenceData {
      const questionsMap = buildQuestionsMap();
      const qs = questionsMap.get(1)!;
      return {
        journey: overrides.journey ?? baseJourney,
        tier:
          overrides.tier !== undefined
            ? overrides.tier
            : {
                id: 'tp-1',
                journeyId: JOURNEY_ID,
                tierNumber: 1,
                status: 'IN_PROGRESS',
                questionsCount: 5,
                unlockedAt: FIXED_NOW,
                completedAt: null,
              },
        questions:
          overrides.questions ??
          qs.map((q, idx) => ({
            id: `jq-${idx + 1}`,
            tierProgressId: 'tp-1',
            questionId: q.id,
            orderIndex: idx + 1,
            category: q.category,
            questionType: q.questionType,
            variants: q.variants,
          })),
        viewerAnswers: overrides.viewerAnswers ?? [
          {
            id: 'ans-1',
            journeyQuestionId: 'jq-1',
            authorUserId: USER_A,
            selectedOptionKey: 'OPT_A',
            textResponse: 'Ma note personnelle',
            submittedAt: FIXED_NOW,
          },
        ],
        partnerAnsweredQuestionIds:
          overrides.partnerAnsweredQuestionIds ?? new Set(['jq-1', 'jq-2']),
        summaryStatus: overrides.summaryStatus !== undefined ? overrides.summaryStatus : null,
      };
    }

    it('throws JourneyNotFoundError when journey does not exist', async () => {
      journeyRepo.findTierWithQuestionsAndProgress.mockResolvedValue(null);
      const useCase = new GetTierDetailUseCase(journeyRepo, profileReader);
      await expect(
        useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(JourneyNotFoundError);
    });

    it('throws JourneyParticipantForbiddenError for non-participant even on locked tier', async () => {
      journeyRepo.findTierWithQuestionsAndProgress.mockResolvedValue(
        makeTierPersistenceData({
          tier: {
            id: 'tp-2',
            journeyId: JOURNEY_ID,
            tierNumber: 2,
            status: 'LOCKED',
            questionsCount: 5,
            unlockedAt: null,
            completedAt: null,
          },
        }),
      );
      const useCase = new GetTierDetailUseCase(journeyRepo, profileReader);
      await expect(
        useCase.execute({ userId: STRANGER, journeyId: JOURNEY_ID, tierNumber: 2 }),
      ).rejects.toThrow(JourneyParticipantForbiddenError);
    });

    it('throws TierNotFoundError when tier row does not exist', async () => {
      journeyRepo.findTierWithQuestionsAndProgress.mockResolvedValue(
        makeTierPersistenceData({ tier: null }),
      );
      const useCase = new GetTierDetailUseCase(journeyRepo, profileReader);
      await expect(
        useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 }),
      ).rejects.toThrow(TierNotFoundError);
    });

    it('throws TierLockedError (403 TIER_LOCKED) when tier is LOCKED', async () => {
      journeyRepo.findTierWithQuestionsAndProgress.mockResolvedValue(
        makeTierPersistenceData({
          tier: {
            id: 'tp-2',
            journeyId: JOURNEY_ID,
            tierNumber: 2,
            status: 'LOCKED',
            questionsCount: 5,
            unlockedAt: null,
            completedAt: null,
          },
        }),
      );
      const useCase = new GetTierDetailUseCase(journeyRepo, profileReader);
      await expect(
        useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 2 }),
      ).rejects.toThrow(TierLockedError);
    });

    it('returns WITH_FAITH variant and myAnswer without partnerAnswer (R1 & R3)', async () => {
      journeyRepo.findTierWithQuestionsAndProgress.mockResolvedValue(makeTierPersistenceData());
      profileReader.findParticipantStates.mockResolvedValue(
        new Map([
          [
            USER_A,
            buildParticipant(USER_A, {
              faithPreference: 'WITH_FAITH',
              hasActiveFaithConsent: true,
            }),
          ],
          [
            USER_B,
            buildParticipant(USER_B, {
              faithPreference: 'WITH_FAITH',
              hasActiveFaithConsent: true,
            }),
          ],
        ]),
      );

      const useCase = new GetTierDetailUseCase(journeyRepo, profileReader);
      const res = await useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 });

      expect(res.totalQuestions).toBe(10);
      expect(res.myAnsweredCount).toBe(1);
      expect(res.partnerAnsweredCount).toBe(2);
      expect(res.isRevealed).toBe(false);
      expect(res.summaryAvailable).toBe(false);
      expect(res.questions[0].promptText).toBe('Question foi 1.1');
      expect(res.questions[0].options.map((o) => o.orderIndex)).toEqual([1, 2]);
      expect(res.questions[0].myAnswer).toEqual({
        answerId: 'ans-1',
        selectedOptionKey: 'OPT_A',
        selectedOptionLabel: 'Option A foi',
        textResponse: 'Ma note personnelle',
        submittedAt: FIXED_NOW.toISOString(),
      });
      expect(res.questions[0].partnerHasAnswered).toBe(true);
      expect(res.questions[1].partnerHasAnswered).toBe(true);
      expect(res.questions[2].partnerHasAnswered).toBe(false);
      for (const q of res.questions) {
        expect('partnerAnswer' in q).toBe(false);
      }
    });

    it('switches IN_PROGRESS tier to WITHOUT_FAITH if participant revoked faith consent mid-journey (INV-R3-03)', async () => {
      journeyRepo.findTierWithQuestionsAndProgress.mockResolvedValue(makeTierPersistenceData());
      profileReader.findParticipantStates.mockResolvedValue(
        new Map([
          [
            USER_A,
            buildParticipant(USER_A, {
              faithPreference: 'WITH_FAITH',
              hasActiveFaithConsent: true,
            }),
          ],
          [
            USER_B,
            buildParticipant(USER_B, {
              faithPreference: 'WITHOUT_FAITH',
              hasActiveFaithConsent: false,
            }),
          ],
        ]),
      );

      const useCase = new GetTierDetailUseCase(journeyRepo, profileReader);
      const res = await useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 });

      expect(res.questions[0].promptText).toBe('Question sans foi 1.1');
      expect(res.questions[0].myAnswer?.selectedOptionLabel).toBe('Option A sans foi');
    });

    it('never exposes partnerAnswer even when tier is COMPLETED (isRevealed=true, summaryAvailable=true)', async () => {
      journeyRepo.findTierWithQuestionsAndProgress.mockResolvedValue(
        makeTierPersistenceData({
          tier: {
            id: 'tp-1',
            journeyId: JOURNEY_ID,
            tierNumber: 1,
            status: 'COMPLETED',
            questionsCount: 5,
            unlockedAt: FIXED_NOW,
            completedAt: FIXED_NOW,
          },
          summaryStatus: 'READY',
        }),
      );

      const useCase = new GetTierDetailUseCase(journeyRepo, profileReader);
      const res = await useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 });

      expect(res.isRevealed).toBe(true);
      expect(res.summaryAvailable).toBe(true);
      expect(profileReader.findParticipantStates).not.toHaveBeenCalled();
      for (const q of res.questions) {
        expect('partnerAnswer' in q).toBe(false);
      }
    });

    it('handles open-text answers (selectedOptionKey null) and unknown option keys cleanly', async () => {
      journeyRepo.findTierWithQuestionsAndProgress.mockResolvedValue(
        makeTierPersistenceData({
          journey: { ...baseJourney, faithMode: 'WITHOUT_FAITH' },
          viewerAnswers: [
            {
              id: 'ans-open',
              journeyQuestionId: 'jq-1',
              authorUserId: USER_A,
              selectedOptionKey: null,
              textResponse: 'Réponse libre',
              submittedAt: FIXED_NOW,
            },
            {
              id: 'ans-unknown-opt',
              journeyQuestionId: 'jq-2',
              authorUserId: USER_A,
              selectedOptionKey: 'UNKNOWN_KEY',
              textResponse: null,
              submittedAt: FIXED_NOW,
            },
          ],
        }),
      );

      const useCase = new GetTierDetailUseCase(journeyRepo, profileReader);
      const res = await useCase.execute({ userId: USER_A, journeyId: JOURNEY_ID, tierNumber: 1 });

      expect(res.questions[0].myAnswer?.selectedOptionLabel).toBeNull();
      expect(res.questions[0].myAnswer?.textResponse).toBe('Réponse libre');
      expect(res.questions[1].myAnswer?.selectedOptionLabel).toBeNull();
    });

    it('throws if JourneyViewMapper.toTierDetail is called without tier', () => {
      expect(() =>
        JourneyViewMapper.toTierDetail(makeTierPersistenceData({ tier: null }), 'WITHOUT_FAITH'),
      ).toThrow();
    });
  });
});
