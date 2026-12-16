import { PublicPartnerProfileMapper } from '../../src/modules/matching/application/mappers/public-partner-profile.mapper';
import { BlockUserUseCase } from '../../src/modules/matching/application/use-cases/block-user.use-case';
import { GetDailySuggestionsUseCase } from '../../src/modules/matching/application/use-cases/get-daily-suggestions.use-case';
import { ListBlocksUseCase } from '../../src/modules/matching/application/use-cases/list-blocks.use-case';
import { ListIncomingInterestsUseCase } from '../../src/modules/matching/application/use-cases/list-incoming-interests.use-case';
import { ListMatchesUseCase } from '../../src/modules/matching/application/use-cases/list-matches.use-case';
import { SearchProfilesUseCase } from '../../src/modules/matching/application/use-cases/search-profiles.use-case';
import { SubmitDecisionUseCase } from '../../src/modules/matching/application/use-cases/submit-decision.use-case';
import { UnblockUserUseCase } from '../../src/modules/matching/application/use-cases/unblock-user.use-case';
import { UnmatchUseCase } from '../../src/modules/matching/application/use-cases/unmatch.use-case';
import {
  AlreadyDecidedError,
  AlreadyMatchedError,
  BlockNotFoundError,
  DailySuggestionLimitReachedError,
  DiscoverableProfileRequiredError,
  MatchBlockedError,
  MatchNotFoundError,
  MatchParticipantForbiddenError,
  SelfBlockNotAllowedError,
  SelfDecisionNotAllowedError,
  TargetNotInDailySuggestionsError,
  TargetProfileUnavailableError,
  TargetUserNotFoundError,
  UserAlreadyBlockedError,
  UserBlockedInteractionError,
} from '../../src/modules/matching/domain/errors/matching.errors';
import { DailyQuotaPolicy } from '../../src/modules/matching/domain/policies/daily-quota.policy';
import { PrismaDailySuggestionRepository } from '../../src/modules/matching/infrastructure/prisma/prisma-daily-suggestion.repository';
import { PrismaMatchDecisionRepository } from '../../src/modules/matching/infrastructure/prisma/prisma-match-decision.repository';
import { PrismaMatchRepository } from '../../src/modules/matching/infrastructure/prisma/prisma-match.repository';
import { PrismaMatchingProfileReader } from '../../src/modules/matching/infrastructure/prisma/prisma-matching-profile.reader';
import { PrismaMatchingUnitOfWork } from '../../src/modules/matching/infrastructure/prisma/prisma-matching-unit-of-work';
import { PrismaUserBlockRepository } from '../../src/modules/matching/infrastructure/prisma/prisma-user-block.repository';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { AccountBlockedEvent } from '../../src/shared/events/account.events';
import { JourneyStatusChangedEvent } from '../../src/shared/events/journey.events';
import {
  InterestReceivedEvent,
  MatchCreatedEvent,
  MatchUnmatchedEvent,
} from '../../src/shared/events/matching.events';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { InMemoryMatchingPrismaMock } from './in-memory-matching-prisma';

describe('Matching Use-Cases (Unit)', () => {
  const SARAH_ID = '11111111-1111-4111-8111-111111111111';
  const DAVID_ID = '22222222-2222-4222-8222-222222222222';
  const ALEX_ID = '33333333-3333-4333-8333-333333333333';

  let prismaMock: InMemoryMatchingPrismaMock;
  let profileReader: PrismaMatchingProfileReader;
  let dailySuggestionRepo: PrismaDailySuggestionRepository;
  let matchDecisionRepo: PrismaMatchDecisionRepository;
  let matchRepo: PrismaMatchRepository;
  let userBlockRepo: PrismaUserBlockRepository;
  let unitOfWork: PrismaMatchingUnitOfWork;
  let dailyQuotaPolicy: DailyQuotaPolicy;
  let publishedEvents: unknown[];
  let eventBus: IDomainEventBus;
  let clock: IClock;
  let idSeq: number;
  let idGenerator: IIdGenerator;

  let getDailySuggestionsUseCase: GetDailySuggestionsUseCase;
  let submitDecisionUseCase: SubmitDecisionUseCase;
  let listIncomingInterestsUseCase: ListIncomingInterestsUseCase;
  let searchProfilesUseCase: SearchProfilesUseCase;
  let listMatchesUseCase: ListMatchesUseCase;
  let unmatchUseCase: UnmatchUseCase;
  let listBlocksUseCase: ListBlocksUseCase;
  let blockUserUseCase: BlockUserUseCase;
  let unblockUserUseCase: UnblockUserUseCase;

  beforeEach(() => {
    prismaMock = new InMemoryMatchingPrismaMock();
    const asPrisma = prismaMock as unknown as PrismaService;
    profileReader = new PrismaMatchingProfileReader(asPrisma);
    dailySuggestionRepo = new PrismaDailySuggestionRepository(asPrisma);
    matchDecisionRepo = new PrismaMatchDecisionRepository(asPrisma);
    matchRepo = new PrismaMatchRepository(asPrisma);
    userBlockRepo = new PrismaUserBlockRepository(asPrisma);
    unitOfWork = new PrismaMatchingUnitOfWork(asPrisma);
    dailyQuotaPolicy = new DailyQuotaPolicy(5);

    publishedEvents = [];
    eventBus = {
      publish: async (event) => {
        publishedEvents.push(event);
      },
      publishAll: async (events) => {
        publishedEvents.push(...events);
      },
    };

    const fixedNow = new Date('2026-11-28T12:00:00.000Z');
    clock = {
      now: () => new Date(fixedNow.getTime()),
      todayUtcDateString: () => '2026-11-28',
    };

    idSeq = 0;
    idGenerator = {
      nextUuid: () => {
        idSeq += 1;
        return `aaaaaaaa-aaaa-4aaa-8aaa-${String(idSeq).padStart(12, '0')}`;
      },
    };

    getDailySuggestionsUseCase = new GetDailySuggestionsUseCase(
      profileReader,
      dailySuggestionRepo,
      matchDecisionRepo,
      matchRepo,
      userBlockRepo,
      dailyQuotaPolicy,
      clock,
      idGenerator,
    );
    submitDecisionUseCase = new SubmitDecisionUseCase(
      profileReader,
      dailySuggestionRepo,
      matchDecisionRepo,
      matchRepo,
      userBlockRepo,
      unitOfWork,
      dailyQuotaPolicy,
      eventBus,
      clock,
      idGenerator,
    );
    listIncomingInterestsUseCase = new ListIncomingInterestsUseCase(
      profileReader,
      matchDecisionRepo,
      matchRepo,
      userBlockRepo,
      clock,
    );
    searchProfilesUseCase = new SearchProfilesUseCase(
      profileReader,
      matchDecisionRepo,
      matchRepo,
      userBlockRepo,
      clock,
    );
    listMatchesUseCase = new ListMatchesUseCase(matchRepo, profileReader, clock);
    unmatchUseCase = new UnmatchUseCase(matchRepo, unitOfWork, eventBus, clock);
    listBlocksUseCase = new ListBlocksUseCase(userBlockRepo);
    blockUserUseCase = new BlockUserUseCase(
      profileReader,
      userBlockRepo,
      unitOfWork,
      eventBus,
      clock,
      idGenerator,
    );
    unblockUserUseCase = new UnblockUserUseCase(userBlockRepo);
  });

  it('requires discoverable active caller profile for suggestions and decisions', async () => {
    await expect(getDailySuggestionsUseCase.execute({ userId: SARAH_ID })).rejects.toThrow(
      DiscoverableProfileRequiredError,
    );

    prismaMock.seedUserAndProfile({ id: SARAH_ID }, { isDiscoverable: false });
    await expect(getDailySuggestionsUseCase.execute({ userId: SARAH_ID })).rejects.toThrow(
      DiscoverableProfileRequiredError,
    );

    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: DAVID_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
    ).rejects.toThrow(DiscoverableProfileRequiredError);
  });

  it('maps PublicPartnerProfileSummary without leaking latitude/longitude and computes distance when caller is null or present', () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID, birthDate: new Date('1996-05-15T00:00:00.000Z') },
      { latitude: 48.8566, longitude: 2.3522 },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID, birthDate: new Date('1994-05-15T00:00:00.000Z') },
      { latitude: 48.8566, longitude: 2.3522, displayName: 'David' },
    );

    const davidCandidate = {
      userId: DAVID_ID,
      displayName: 'David',
      bio: 'Bio',
      city: 'Paris',
      countryCode: 'FR',
      latitude: 48.8566,
      longitude: 2.3522,
      searchRadiusKm: null,
      avatarUrl: null,
      birthDate: new Date('1994-05-15T00:00:00.000Z'),
      gender: 'MAN' as const,
      seekingGenders: ['WOMAN' as const],
      relationshipMode: 'DATING' as const,
      faithPreference: 'WITH_FAITH' as const,
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY'],
      ageRangeMin: 20,
      ageRangeMax: 40,
      isDiscoverable: true,
      accountStatus: 'ACTIVE' as const,
    };

    const withCaller = PublicPartnerProfileMapper.toSummary(
      { latitude: 48.8566, longitude: 2.3522 },
      davidCandidate,
      clock.now(),
    );
    expect(withCaller.distanceKm).toBe(0);
    expect((withCaller as unknown as Record<string, unknown>).latitude).toBeUndefined();
    expect((withCaller as unknown as Record<string, unknown>).longitude).toBeUndefined();

    const withoutCaller = PublicPartnerProfileMapper.toSummary(null, davidCandidate, clock.now());
    expect(withoutCaller.distanceKm).toBeNull();
  });

  it('handles SubmitDecision error branches (self, blocked, already matched, already decided, quota, missing suggestion, unavailable target)', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      { gender: 'WOMAN', seekingGenders: ['MAN'], relationshipMode: 'DATING' },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      { gender: 'MAN', seekingGenders: ['WOMAN'], relationshipMode: 'DATING' },
    );

    // Self decision
    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: SARAH_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
    ).rejects.toThrow(SelfDecisionNotAllowedError);

    // Not in daily suggestions
    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: DAVID_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
    ).rejects.toThrow(TargetNotInDailySuggestionsError);

    // Generate suggestion for Sarah
    const suggestions = await getDailySuggestionsUseCase.execute({ userId: SARAH_ID });
    expect(suggestions.items).toHaveLength(1);

    // Target becomes non-discoverable after suggestion was generated
    prismaMock.profiles.get(DAVID_ID)!.isDiscoverable = false;
    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: DAVID_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
    ).rejects.toThrow(TargetProfileUnavailableError);

    // Restore David and submit PASS
    prismaMock.profiles.get(DAVID_ID)!.isDiscoverable = true;
    const passResult = await submitDecisionUseCase.execute({
      userId: SARAH_ID,
      targetUserId: DAVID_ID,
      decision: 'PASS',
      mode: 'DATING',
    });
    expect(passResult).toEqual({
      decision: 'PASS',
      isMutualMatch: false,
      matchId: null,
      journeyId: null,
      conversationId: null,
    });

    // Already decided
    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: DAVID_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
    ).rejects.toThrow(AlreadyDecidedError);

    // Blocked interaction
    prismaMock.userBlocks.push({
      id: 'blk-1',
      blockerUserId: DAVID_ID,
      blockedUserId: SARAH_ID,
      createdAt: clock.now(),
    });
    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: DAVID_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
    ).rejects.toThrow(UserBlockedInteractionError);
  });

  it('enforces daily decision quota (429) and AlreadyMatchedError', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      { relationshipMode: 'BOTH', seekingGenders: [] },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      { relationshipMode: 'BOTH', seekingGenders: [] },
    );
    prismaMock.seedUserAndProfile(
      { id: ALEX_ID },
      { relationshipMode: 'BOTH', seekingGenders: [] },
    );

    // Seed 5 decisions today for Sarah to hit daily limit
    for (let i = 0; i < 5; i += 1) {
      prismaMock.matchDecisions.push({
        id: `d-${i}`,
        fromUserId: SARAH_ID,
        toUserId: `99999999-9999-4999-8999-00000000000${i}`,
        decision: 'PASS',
        mode: 'FRIENDSHIP',
        decidedAt: clock.now(),
      });
    }

    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: DAVID_ID,
        decision: 'INTERESTED',
        mode: 'FRIENDSHIP',
      }),
    ).rejects.toThrow(DailySuggestionLimitReachedError);

    // Seed active match between Sarah and Alex
    const [low, high] = SARAH_ID < ALEX_ID ? [SARAH_ID, ALEX_ID] : [ALEX_ID, SARAH_ID];
    prismaMock.matches.set('m-1', {
      id: 'm-1',
      userLowId: low,
      userHighId: high,
      effectiveMode: 'FRIENDSHIP',
      status: 'ACTIVE',
      matchedAt: clock.now(),
      closedAt: null,
      closedById: null,
    });

    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: ALEX_ID,
        decision: 'INTERESTED',
        mode: 'FRIENDSHIP',
      }),
    ).rejects.toThrow(AlreadyMatchedError);
  });

  it('creates Match + open Conversation atomically on mutual INTERESTED and emits MatchCreatedEvent', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      {
        gender: 'WOMAN',
        seekingGenders: ['MAN'],
        relationshipMode: 'DATING',
        faithPreference: 'WITHOUT_FAITH',
      },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      {
        gender: 'MAN',
        seekingGenders: ['WOMAN'],
        relationshipMode: 'DATING',
        faithPreference: 'WITH_FAITH',
      },
    );

    await getDailySuggestionsUseCase.execute({ userId: SARAH_ID });
    await getDailySuggestionsUseCase.execute({ userId: DAVID_ID });

    const first = await submitDecisionUseCase.execute({
      userId: SARAH_ID,
      targetUserId: DAVID_ID,
      decision: 'INTERESTED',
      mode: 'DATING',
    });
    expect(first.isMutualMatch).toBe(false);
    expect(publishedEvents).toHaveLength(1);
    expect(publishedEvents[0]).toBeInstanceOf(InterestReceivedEvent);

    const second = await submitDecisionUseCase.execute({
      userId: DAVID_ID,
      targetUserId: SARAH_ID,
      decision: 'INTERESTED',
      mode: 'DATING',
    });
    expect(second.isMutualMatch).toBe(true);
    expect(second.matchId).toBeTruthy();
    expect(second.conversationId).toBeTruthy();

    expect(publishedEvents).toHaveLength(2);
    expect(publishedEvents[1]).toBeInstanceOf(MatchCreatedEvent);

    const matches = await listMatchesUseCase.execute({ userId: SARAH_ID });
    expect(matches.items).toHaveLength(1);
    expect(matches.items[0].partner.userId).toBe(DAVID_ID);
    expect(matches.items[0].conversationId).toBe(second.conversationId);
  });

  it('unmatches cleanly, closes journey and conversation, and handles error states', async () => {
    prismaMock.seedUserAndProfile({ id: SARAH_ID }, {});
    prismaMock.seedUserAndProfile({ id: DAVID_ID }, {});

    await expect(unmatchUseCase.execute({ userId: SARAH_ID, matchId: 'missing' })).rejects.toThrow(
      MatchNotFoundError,
    );

    prismaMock.matches.set('m-1', {
      id: 'm-1',
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: 'DATING',
      status: 'ACTIVE',
      matchedAt: clock.now(),
      closedAt: null,
      closedById: null,
    });
    prismaMock.duoJourneys.set('j-1', {
      id: 'j-1',
      matchId: 'm-1',
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      mode: 'DATING',
      faithMode: 'WITHOUT_FAITH',
      status: 'ACTIVE',
      currentTierNumber: 1,
      totalTiers: 5,
      startedAt: clock.now(),
      completedAt: null,
      updatedAt: clock.now(),
    });
    prismaMock.conversations.set('c-1', {
      id: 'c-1',
      matchId: 'm-1',
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      isReadOnly: false,
      lastMessageAt: null,
      createdAt: clock.now(),
    });

    await expect(unmatchUseCase.execute({ userId: ALEX_ID, matchId: 'm-1' })).rejects.toThrow(
      MatchParticipantForbiddenError,
    );

    await unmatchUseCase.execute({ userId: SARAH_ID, matchId: 'm-1' });
    expect(prismaMock.matches.get('m-1')?.status).toBe('UNMATCHED');
    expect(prismaMock.duoJourneys.get('j-1')?.status).toBe('UNMATCHED');
    expect(prismaMock.conversations.get('c-1')?.isReadOnly).toBe(true);
    expect(publishedEvents).toHaveLength(2);
    expect(publishedEvents[0]).toBeInstanceOf(MatchUnmatchedEvent);
    expect(publishedEvents[1]).toBeInstanceOf(JourneyStatusChangedEvent);

    // Idempotent when already UNMATCHED
    await unmatchUseCase.execute({ userId: SARAH_ID, matchId: 'm-1' });
    expect(publishedEvents).toHaveLength(2);

    // Throws MatchBlockedError when status is BLOCKED
    prismaMock.matches.get('m-1')!.status = 'BLOCKED';
    await expect(unmatchUseCase.execute({ userId: SARAH_ID, matchId: 'm-1' })).rejects.toThrow(
      MatchBlockedError,
    );
  });

  it('blocks, lists, and unblocks users while closing shared relations and enforcing constraints', async () => {
    prismaMock.seedUserAndProfile({ id: SARAH_ID }, { displayName: 'Sarah' });
    prismaMock.seedUserAndProfile({ id: DAVID_ID }, { displayName: 'David' });

    await expect(
      blockUserUseCase.execute({ blockerUserId: SARAH_ID, blockedUserId: SARAH_ID }),
    ).rejects.toThrow(SelfBlockNotAllowedError);

    await expect(
      blockUserUseCase.execute({ blockerUserId: SARAH_ID, blockedUserId: ALEX_ID }),
    ).rejects.toThrow(TargetUserNotFoundError);

    prismaMock.matches.set('m-1', {
      id: 'm-1',
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: 'DATING',
      status: 'ACTIVE',
      matchedAt: clock.now(),
      closedAt: null,
      closedById: null,
    });

    const blocked = await blockUserUseCase.execute({
      blockerUserId: SARAH_ID,
      blockedUserId: DAVID_ID,
    });
    expect(blocked.blockedUserId).toBe(DAVID_ID);
    expect(blocked.displayName).toBe('David');
    expect(publishedEvents[0]).toBeInstanceOf(AccountBlockedEvent);

    await expect(
      blockUserUseCase.execute({ blockerUserId: SARAH_ID, blockedUserId: DAVID_ID }),
    ).rejects.toThrow(UserAlreadyBlockedError);

    const blocksList = await listBlocksUseCase.execute({ userId: SARAH_ID });
    expect(blocksList.items).toHaveLength(1);
    expect(blocksList.items[0].displayName).toBe('David');

    await unblockUserUseCase.execute({ blockerUserId: SARAH_ID, blockedUserId: DAVID_ID });
    expect(prismaMock.userBlocks).toHaveLength(0);

    await expect(
      unblockUserUseCase.execute({ blockerUserId: SARAH_ID, blockedUserId: DAVID_ID }),
    ).rejects.toThrow(BlockNotFoundError);
  });

  it('normalizes uppercase UUIDs in SubmitDecisionUseCase, BlockUserUseCase, UnblockUserUseCase, UnmatchUseCase, and PrismaUserBlockRepository', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      {
        gender: 'WOMAN',
        seekingGenders: ['MAN'],
        relationshipMode: 'DATING',
        displayName: 'Sarah',
      },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      {
        gender: 'MAN',
        seekingGenders: ['WOMAN'],
        relationshipMode: 'DATING',
        displayName: 'David',
      },
    );

    await getDailySuggestionsUseCase.execute({ userId: SARAH_ID });
    await getDailySuggestionsUseCase.execute({ userId: DAVID_ID });

    // Self-block with uppercase UUID still rejected
    await expect(
      blockUserUseCase.execute({
        blockerUserId: SARAH_ID.toUpperCase(),
        blockedUserId: SARAH_ID,
      }),
    ).rejects.toThrow(SelfBlockNotAllowedError);

    // Self-decision with uppercase UUID still rejected
    await expect(
      submitDecisionUseCase.execute({
        userId: SARAH_ID.toUpperCase(),
        targetUserId: SARAH_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
    ).rejects.toThrow(SelfDecisionNotAllowedError);

    // Decisions submitted with uppercase target IDs still match canonically
    await submitDecisionUseCase.execute({
      userId: SARAH_ID.toUpperCase(),
      targetUserId: DAVID_ID.toUpperCase(),
      decision: 'INTERESTED',
      mode: 'DATING',
    });
    const mutual = await submitDecisionUseCase.execute({
      userId: DAVID_ID.toUpperCase(),
      targetUserId: SARAH_ID.toUpperCase(),
      decision: 'INTERESTED',
      mode: 'DATING',
    });
    expect(mutual.isMutualMatch).toBe(true);
    const storedMatch = prismaMock.matches.get(mutual.matchId!)!;
    expect(storedMatch.userLowId).toBe(SARAH_ID);
    expect(storedMatch.userHighId).toBe(DAVID_ID);

    // Block with uppercase UUIDs closes match and normalizes block record
    const blockRes = await blockUserUseCase.execute({
      blockerUserId: DAVID_ID.toUpperCase(),
      blockedUserId: SARAH_ID.toUpperCase(),
    });
    expect(blockRes.blockedUserId).toBe(SARAH_ID);
    expect(prismaMock.matches.get(mutual.matchId!)?.status).toBe('BLOCKED');

    expect(
      await userBlockRepo.isBlockedEitherWay(SARAH_ID.toUpperCase(), DAVID_ID.toUpperCase()),
    ).toBe(true);

    // Unblock with uppercase UUIDs succeeds
    await unblockUserUseCase.execute({
      blockerUserId: DAVID_ID.toUpperCase(),
      blockedUserId: SARAH_ID.toUpperCase(),
    });
    expect(prismaMock.userBlocks).toHaveLength(0);
  });

  it('serializes concurrent mutual INTERESTED decisions via lockUserPair and enforces transactional quota', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      { gender: 'WOMAN', seekingGenders: ['MAN'], relationshipMode: 'DATING' },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      { gender: 'MAN', seekingGenders: ['WOMAN'], relationshipMode: 'DATING' },
    );
    prismaMock.seedUserAndProfile(
      { id: ALEX_ID },
      { gender: 'MAN', seekingGenders: ['WOMAN'], relationshipMode: 'DATING' },
    );

    await getDailySuggestionsUseCase.execute({ userId: SARAH_ID });
    await getDailySuggestionsUseCase.execute({ userId: DAVID_ID });

    // Concurrent mutual INTERESTED: Promise.all must create exactly 1 Match & 1 MatchCreatedEvent
    const [resSarah, resDavid] = await Promise.all([
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: DAVID_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
      submitDecisionUseCase.execute({
        userId: DAVID_ID,
        targetUserId: SARAH_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
      }),
    ]);

    const mutualResults = [resSarah, resDavid].filter((r) => r.isMutualMatch);
    expect(mutualResults).toHaveLength(1);
    expect(prismaMock.matches.size).toBe(1);
    expect(prismaMock.conversations.size).toBe(1);
    expect(publishedEvents.filter((e) => e instanceof MatchCreatedEvent)).toHaveLength(1);
    expect(prismaMock.queryRawCalls.length).toBeGreaterThanOrEqual(2);
    expect(prismaMock.queryRawCalls[0].sql).toContain('FOR UPDATE');

    // Concurrent quota test: Sarah already made 1 decision above; add 3 more so she is at 4/5
    for (let i = 0; i < 3; i += 1) {
      prismaMock.matchDecisions.push({
        id: `q-${i}`,
        fromUserId: SARAH_ID,
        toUserId: `99999999-9999-4999-8999-00000000000${i}`,
        decision: 'PASS',
        mode: 'DATING',
        decidedAt: clock.now(),
      });
    }

    const fourthCandidateId = '44444444-4444-4444-8444-444444444444';
    prismaMock.seedUserAndProfile(
      { id: fourthCandidateId },
      { gender: 'MAN', seekingGenders: ['WOMAN'], relationshipMode: 'DATING' },
    );
    await getDailySuggestionsUseCase.execute({ userId: SARAH_ID });

    const quotaRace = await Promise.allSettled([
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: ALEX_ID,
        decision: 'PASS',
        mode: 'DATING',
      }),
      submitDecisionUseCase.execute({
        userId: SARAH_ID,
        targetUserId: fourthCandidateId,
        decision: 'PASS',
        mode: 'DATING',
      }),
    ]);

    const fulfilled = quotaRace.filter((r) => r.status === 'fulfilled');
    const rejected = quotaRace.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      DailySuggestionLimitReachedError,
    );
  });

  it('prevents unmatch from overwriting a concurrent BLOCKED or UNMATCHED transition inside transaction', async () => {
    prismaMock.seedUserAndProfile({ id: SARAH_ID }, {});
    prismaMock.seedUserAndProfile({ id: DAVID_ID }, {});

    prismaMock.matches.set('m-race', {
      id: 'm-race',
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: 'DATING',
      status: 'ACTIVE',
      matchedAt: clock.now(),
      closedAt: null,
      closedById: null,
    });

    // Simulate concurrent block winning the lock inside runInTransaction before unmatch runs
    const racingUow = {
      runInTransaction: async <T>(
        work: (
          ctx: Parameters<typeof unitOfWork.runInTransaction>[0] extends (c: infer C) => unknown
            ? C
            : never,
        ) => Promise<T>,
      ): Promise<T> => {
        prismaMock.matches.get('m-race')!.status = 'BLOCKED';
        return unitOfWork.runInTransaction(work);
      },
    };
    const racingUnmatch = new UnmatchUseCase(matchRepo, racingUow, eventBus, clock);

    await expect(racingUnmatch.execute({ userId: SARAH_ID, matchId: 'm-race' })).rejects.toThrow(
      MatchBlockedError,
    );
    expect(prismaMock.matches.get('m-race')?.status).toBe('BLOCKED');
    expect(publishedEvents).toHaveLength(0);

    // Simulate concurrent unmatch already transitioned to UNMATCHED before acquiring lock
    prismaMock.matches.get('m-race')!.status = 'ACTIVE';
    const idempotentRaceUow = {
      runInTransaction: async <T>(
        work: (
          ctx: Parameters<typeof unitOfWork.runInTransaction>[0] extends (c: infer C) => unknown
            ? C
            : never,
        ) => Promise<T>,
      ): Promise<T> => {
        prismaMock.matches.get('m-race')!.status = 'UNMATCHED';
        return unitOfWork.runInTransaction(work);
      },
    };
    const idempotentRaceUnmatch = new UnmatchUseCase(matchRepo, idempotentRaceUow, eventBus, clock);
    await idempotentRaceUnmatch.execute({ userId: SARAH_ID, matchId: 'm-race' });
    expect(publishedEvents).toHaveLength(0);
  });

  it('lists incoming interests (excluding decided/matched/blocked), prioritizes them in daily suggestions, and allows accepting outside suggestions even when outbound quota is exhausted', async () => {
    const fourthId = '44444444-4444-4444-8444-444444444444';
    const fifthId = '55555555-5555-4555-8555-555555555555';
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      { gender: 'WOMAN', seekingGenders: ['MAN'], relationshipMode: 'BOTH' },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      {
        displayName: 'David',
        gender: 'MAN',
        seekingGenders: ['WOMAN'],
        relationshipMode: 'DATING',
        values: [],
        intentions: [],
      },
    );
    prismaMock.seedUserAndProfile(
      { id: ALEX_ID },
      {
        displayName: 'Alex',
        gender: 'MAN',
        seekingGenders: ['WOMAN'],
        relationshipMode: 'DATING',
        values: ['HONESTY', 'KINDNESS'],
        intentions: ['SERIOUS_RELATIONSHIP'],
      },
    );
    prismaMock.seedUserAndProfile(
      { id: fourthId },
      {
        displayName: 'Paul',
        gender: 'MAN',
        seekingGenders: ['WOMAN'],
        relationshipMode: 'DATING',
      },
    );
    prismaMock.seedUserAndProfile(
      { id: fifthId },
      {
        displayName: 'Marc',
        gender: 'MAN',
        seekingGenders: ['WOMAN'],
        relationshipMode: 'DATING',
      },
    );

    // Seed incoming INTERESTED from David (newest), Paul (decided PASS by Sarah), Marc (blocked)
    prismaMock.matchDecisions.push(
      {
        id: 'inc-david',
        fromUserId: DAVID_ID,
        toUserId: SARAH_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
        decidedAt: new Date('2026-11-28T11:30:00.000Z'),
      },
      {
        id: 'inc-paul',
        fromUserId: fourthId,
        toUserId: SARAH_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
        decidedAt: new Date('2026-11-28T11:00:00.000Z'),
      },
      {
        id: 'dec-sarah-paul',
        fromUserId: SARAH_ID,
        toUserId: fourthId,
        decision: 'PASS',
        mode: 'DATING',
        decidedAt: new Date('2026-11-28T11:10:00.000Z'),
      },
      {
        id: 'inc-marc',
        fromUserId: fifthId,
        toUserId: SARAH_ID,
        decision: 'INTERESTED',
        mode: 'DATING',
        decidedAt: new Date('2026-11-28T10:30:00.000Z'),
      },
    );
    prismaMock.userBlocks.push({
      id: 'blk-sarah-marc',
      blockerUserId: SARAH_ID,
      blockedUserId: fifthId,
      createdAt: clock.now(),
    });

    // 1. Incoming interests lists only David (excludes Paul already decided & Marc blocked)
    const incoming = await listIncomingInterestsUseCase.execute(SARAH_ID);
    expect(incoming.total).toBe(1);
    expect(incoming.items[0]).toMatchObject({
      fromUserId: DAVID_ID,
      mode: 'DATING',
    });
    expect(incoming.items[0].profile.displayName).toBe('David');

    // 2. Daily suggestions rank David first with hasIncomingInterest=true + INCOMING_INTEREST tag
    const suggestions = await getDailySuggestionsUseCase.execute({ userId: SARAH_ID });
    expect(suggestions.items[0].profile.userId).toBe(DAVID_ID);
    expect(suggestions.items[0].hasIncomingInterest).toBe(true);
    expect(suggestions.items[0].reasonTags).toContain('INCOMING_INTEREST');
    expect(suggestions.items[1].profile.userId).toBe(ALEX_ID);
    expect(suggestions.items[1].hasIncomingInterest).toBe(false);

    // 3. Even if David is NOT in Sarah's daily_suggestions AND Sarah already hit her 5 outbound quota today,
    // Sarah can accept David's incoming interest and form a mutual match.
    prismaMock.dailySuggestions.length = 0;
    for (let i = 0; i < 5; i += 1) {
      prismaMock.matchDecisions.push({
        id: `quota-${i}`,
        fromUserId: SARAH_ID,
        toUserId: `99999999-9999-4999-8999-00000000001${i}`,
        decision: 'PASS',
        mode: 'DATING',
        decidedAt: clock.now(),
      });
    }

    const accepted = await submitDecisionUseCase.execute({
      userId: SARAH_ID,
      targetUserId: DAVID_ID,
      decision: 'INTERESTED',
      mode: 'DATING',
    });
    expect(accepted.isMutualMatch).toBe(true);
    expect(accepted.matchId).toBeTruthy();

    // Once matched, David no longer appears in incoming interests
    const afterMatchIncoming = await listIncomingInterestsUseCase.execute(SARAH_ID);
    expect(afterMatchIncoming.total).toBe(0);
  });

  it('searches discoverable profiles by pseudo and supports SubmitDecision with fromSearch=true', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      { gender: 'WOMAN', seekingGenders: ['MAN'], relationshipMode: 'BOTH' },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      { displayName: 'DavidB', gender: 'MAN', seekingGenders: ['WOMAN'], relationshipMode: 'DATING' },
    );
    prismaMock.seedUserAndProfile(
      { id: ALEX_ID },
      { displayName: 'Alexandre', gender: 'MAN', seekingGenders: ['WOMAN'], relationshipMode: 'DATING' },
    );

    const tooShort = await searchProfilesUseCase.execute({ userId: SARAH_ID, query: 'd' });
    expect(tooShort.total).toBe(0);

    const found = await searchProfilesUseCase.execute({ userId: SARAH_ID, query: 'david' });
    expect(found.total).toBe(1);
    expect(found.items[0].profile.userId).toBe(DAVID_ID);
    expect(found.items[0].alreadyMatched).toBe(false);

    // Decision from search succeeds without daily_suggestions row
    const res = await submitDecisionUseCase.execute({
      userId: SARAH_ID,
      targetUserId: DAVID_ID,
      decision: 'INTERESTED',
      mode: 'DATING',
      fromSearch: true,
    });
    expect(res.decision).toBe('INTERESTED');
    expect(res.isMutualMatch).toBe(false);
  });

  it('computes hasPendingJourneyTurn accurately on active matches', async () => {
    prismaMock.seedUserAndProfile({ id: SARAH_ID }, { displayName: 'Sarah' });
    prismaMock.seedUserAndProfile({ id: DAVID_ID }, { displayName: 'David' });

    prismaMock.matches.set('m-turn', {
      id: 'm-turn',
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: 'DATING',
      status: 'ACTIVE',
      matchedAt: clock.now(),
      closedAt: null,
      closedById: null,
    });

    // No journey yet -> false
    let res = await listMatchesUseCase.execute({ userId: SARAH_ID });
    expect(res.items[0].hasPendingJourneyTurn).toBe(false);

    // Active journey with IN_PROGRESS tier 1 (5 questions) and 0 answers by Sarah -> true
    prismaMock.duoJourneys.set('j-turn', {
      id: 'j-turn',
      matchId: 'm-turn',
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      mode: 'DATING',
      faithMode: 'WITHOUT_FAITH',
      status: 'ACTIVE',
      currentTierNumber: 1,
      totalTiers: 30,
      startedAt: clock.now(),
      completedAt: null,
      updatedAt: clock.now(),
    });
    prismaMock.tierProgresses.set('tp-1', {
      id: 'tp-1',
      journeyId: 'j-turn',
      tierNumber: 1,
      status: 'IN_PROGRESS',
      questionsCount: 5,
      unlockedAt: clock.now(),
      completedAt: null,
    });

    res = await listMatchesUseCase.execute({ userId: SARAH_ID });
    expect(res.items[0].hasPendingJourneyTurn).toBe(true);

    // Sarah answers all 5 questions -> false for Sarah, still true for David
    for (let i = 1; i <= 5; i += 1) {
      prismaMock.journeyAnswers.push({
        id: `ans-${i}`,
        journeyId: 'j-turn',
        tierProgressId: 'tp-1',
        authorUserId: SARAH_ID,
      });
    }
    res = await listMatchesUseCase.execute({ userId: SARAH_ID });
    expect(res.items[0].hasPendingJourneyTurn).toBe(false);

    const davidRes = await listMatchesUseCase.execute({ userId: DAVID_ID });
    expect(davidRes.items[0].hasPendingJourneyTurn).toBe(true);

    // Advance to tier 3 with 2 tiers already COMPLETED today -> false (daily limit 2 reached)
    prismaMock.duoJourneys.get('j-turn')!.currentTierNumber = 3;
    prismaMock.tierProgresses.get('tp-1')!.status = 'COMPLETED';
    prismaMock.tierProgresses.get('tp-1')!.completedAt = new Date('2026-11-28T09:00:00.000Z');
    prismaMock.tierProgresses.set('tp-2', {
      id: 'tp-2',
      journeyId: 'j-turn',
      tierNumber: 2,
      status: 'COMPLETED',
      questionsCount: 5,
      unlockedAt: clock.now(),
      completedAt: new Date('2026-11-28T10:00:00.000Z'),
    });
    prismaMock.tierProgresses.set('tp-3', {
      id: 'tp-3',
      journeyId: 'j-turn',
      tierNumber: 3,
      status: 'IN_PROGRESS',
      questionsCount: 5,
      unlockedAt: clock.now(),
      completedAt: null,
    });

    const limitReachedRes = await listMatchesUseCase.execute({ userId: DAVID_ID });
    expect(limitReachedRes.items[0].hasPendingJourneyTurn).toBe(false);
  });
});
