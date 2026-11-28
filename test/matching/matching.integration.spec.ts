import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import {
  AccountRole,
  AccountStatus,
  FaithPreference,
  Gender,
  RelationshipMode,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { EnvConfig } from '../../src/shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../src/shared/domain/ports/clock.port';
import { ACCOUNT_BLOCKED_EVENT, AccountBlockedEvent } from '../../src/shared/events/account.events';
import {
  MATCH_CREATED_EVENT,
  MATCH_UNMATCHED_EVENT,
  MatchCreatedEvent,
  MatchUnmatchedEvent,
} from '../../src/shared/events/matching.events';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { createTestAccessToken } from '../helpers/jwt.helper';
import { InMemoryMatchingPrismaMock } from './in-memory-matching-prisma';

describe('Matching & Blocks Module HTTP Integration (/api/v1/matching/*, /api/v1/blocks*)', () => {
  let app: INestApplication;
  let jwtSecret: string;
  let eventEmitter: EventEmitter2;

  const prismaMock = new InMemoryMatchingPrismaMock();
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');
  const fixedClock: IClock = {
    now: () => new Date(fixedNow.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };
  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    onModuleDestroy: jest.fn(),
  };

  const matchCreatedEvents: MatchCreatedEvent[] = [];
  const matchUnmatchedEvents: MatchUnmatchedEvent[] = [];
  const accountBlockedEvents: AccountBlockedEvent[] = [];

  const SARAH_ID = '11111111-1111-4111-8111-111111111111';
  const DAVID_ID = '22222222-2222-4222-8222-222222222222';
  const STRANGER_ID = '99999999-9999-4999-8999-999999999999';

  function authHeader(userId: string): string {
    const token = createTestAccessToken(
      {
        sub: userId,
        email: `user-${userId.slice(0, 6)}@oanyeh.local`,
        role: AccountRole.USER,
        status: AccountStatus.ACTIVE,
      },
      jwtSecret,
    );
    return `Bearer ${token}`;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue(redisMock)
      .overrideProvider(CLOCK_PORT)
      .useValue(fixedClock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
      }),
    );
    await app.init();

    const configService = app.get<ConfigService<EnvConfig, true>>(ConfigService);
    jwtSecret = configService.get('JWT_ACCESS_SECRET', { infer: true });

    eventEmitter = moduleRef.get(EventEmitter2);
    eventEmitter.on(MATCH_CREATED_EVENT, (event: MatchCreatedEvent) => {
      matchCreatedEvents.push(event);
    });
    eventEmitter.on(MATCH_UNMATCHED_EVENT, (event: MatchUnmatchedEvent) => {
      matchUnmatchedEvents.push(event);
    });
    eventEmitter.on(ACCOUNT_BLOCKED_EVENT, (event: AccountBlockedEvent) => {
      accountBlockedEvents.push(event);
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    matchCreatedEvents.length = 0;
    matchUnmatchedEvents.length = 0;
    accountBlockedEvents.length = 0;
    jest.clearAllMocks();
  });

  it('rejects unauthenticated requests with 401 across all matching and blocks endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/matching/suggestions').expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/matching/decisions')
      .send({ targetUserId: DAVID_ID, decision: 'INTERESTED', mode: 'DATING' })
      .expect(401);
    await request(app.getHttpServer()).get('/api/v1/matching/matches').expect(401);
    await request(app.getHttpServer())
      .post(`/api/v1/matching/matches/${DAVID_ID}/unmatch`)
      .expect(401);
    await request(app.getHttpServer()).get('/api/v1/blocks').expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/blocks')
      .send({ blockedUserId: DAVID_ID })
      .expect(401);
    await request(app.getHttpServer()).delete(`/api/v1/blocks/${DAVID_ID}`).expect(401);
  });

  it('enforces daily suggestion quota of 5, filters properly, allows R3 mixed faith, supports D7 RADIUS without exposing lat/lng', async () => {
    // Caller Sarah (WITHOUT_FAITH, Paris)
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID, birthDate: new Date('1996-05-15T00:00:00.000Z') },
      {
        displayName: 'Sarah',
        city: 'Paris',
        countryCode: 'FR',
        latitude: 48.8566,
        longitude: 2.3522,
        gender: Gender.WOMAN,
        seekingGenders: [Gender.MAN],
        relationshipMode: RelationshipMode.DATING,
        faithPreference: FaithPreference.WITHOUT_FAITH,
        values: ['HONESTY', 'KINDNESS'],
        intentions: ['SERIOUS_RELATIONSHIP'],
        ageRangeMin: 24,
        ageRangeMax: 38,
      },
    );

    // 7 eligible candidates (including WITH_FAITH per R3)
    const candidateIds: string[] = [];
    for (let i = 1; i <= 7; i += 1) {
      const id = `30000000-0000-4000-8000-00000000000${i}`;
      candidateIds.push(id);
      prismaMock.seedUserAndProfile(
        { id, birthDate: new Date('1994-05-15T00:00:00.000Z') },
        {
          displayName: `Candidat ${i}`,
          city: i <= 2 ? 'Paris' : 'Lyon',
          countryCode: 'FR',
          latitude: i <= 2 ? 48.86 : 45.764,
          longitude: i <= 2 ? 2.35 : 4.8357,
          gender: Gender.MAN,
          seekingGenders: [Gender.WOMAN],
          relationshipMode: RelationshipMode.DATING,
          faithPreference: i === 1 ? FaithPreference.WITH_FAITH : FaithPreference.WITHOUT_FAITH,
          values: i <= 2 ? ['HONESTY', 'KINDNESS'] : ['HONESTY'],
          intentions: ['SERIOUS_RELATIONSHIP'],
          ageRangeMin: 22,
          ageRangeMax: 36,
        },
      );
    }

    // Ineligible candidates: different country, inactive, wrong mode
    prismaMock.seedUserAndProfile(
      { id: '40000000-0000-4000-8000-000000000001' },
      {
        countryCode: 'BE',
        gender: Gender.MAN,
        seekingGenders: [Gender.WOMAN],
        relationshipMode: RelationshipMode.DATING,
      },
    );
    prismaMock.seedUserAndProfile(
      { id: '40000000-0000-4000-8000-000000000002', status: AccountStatus.SUSPENDED },
      {
        countryCode: 'FR',
        gender: Gender.MAN,
        seekingGenders: [Gender.WOMAN],
        relationshipMode: RelationshipMode.DATING,
      },
    );
    prismaMock.seedUserAndProfile(
      { id: '40000000-0000-4000-8000-000000000003' },
      { countryCode: 'FR', gender: Gender.MAN, relationshipMode: RelationshipMode.FRIENDSHIP },
    );

    const res = await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(res.body.suggestionDateUtc).toBe('2026-11-28');
    expect(res.body.dailyLimit).toBe(5);
    expect(res.body.remainingQuota).toBe(5);
    expect(res.body.items).toHaveLength(5);
    expect(res.body.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 5,
      totalPages: 1,
    });

    // Ensure R3: WITH_FAITH candidate 1 is included
    const suggestedIds = res.body.items.map(
      (item: { profile: { userId: string } }) => item.profile.userId,
    );
    expect(suggestedIds).toContain(candidateIds[0]);

    // Ensure no lat/lng leaked and distanceKm is rounded integer
    for (const item of res.body.items) {
      expect(item.profile.latitude).toBeUndefined();
      expect(item.profile.longitude).toBeUndefined();
      expect(Number.isInteger(item.profile.distanceKm)).toBe(true);
    }

    // D7: Filtering by RADIUS=25km only returns Paris candidates (first 2)
    const radiusRes = await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions?locationMode=RADIUS&radiusKm=25')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(radiusRes.body.items).toHaveLength(2);
    expect(
      radiusRes.body.items.every(
        (i: { profile: { distanceKm: number } }) => i.profile.distanceKm <= 25,
      ),
    ).toBe(true);

    // Vote on all 5 daily suggestions -> 5th passes, and remainingQuota reaches 0
    for (const targetId of suggestedIds) {
      await request(app.getHttpServer())
        .post('/api/v1/matching/decisions')
        .set('Authorization', authHeader(SARAH_ID))
        .send({ targetUserId: targetId, decision: 'PASS', mode: 'DATING' })
        .expect(201);
    }

    const afterQuotaRes = await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(afterQuotaRes.body.remainingQuota).toBe(0);
    expect(afterQuotaRes.body.items.every((i: { decided: boolean }) => i.decided === true)).toBe(
      true,
    );

    // 6th decision on candidate 6 fails with 429 DAILY_SUGGESTION_LIMIT_REACHED
    const limitRes = await request(app.getHttpServer())
      .post('/api/v1/matching/decisions')
      .set('Authorization', authHeader(SARAH_ID))
      .send({ targetUserId: candidateIds[5], decision: 'INTERESTED', mode: 'DATING' })
      .expect(429);

    expect(limitRes.body.errorCode).toBe('DAILY_SUGGESTION_LIMIT_REACHED');
  });

  it('forbids voting on a stranger outside today daily suggestions (403 FORBIDDEN)', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      { gender: 'WOMAN', seekingGenders: ['MAN'], relationshipMode: 'DATING' },
    );
    prismaMock.seedUserAndProfile(
      { id: STRANGER_ID },
      { gender: 'MAN', seekingGenders: ['WOMAN'], relationshipMode: 'DATING' },
    );

    const res = await request(app.getHttpServer())
      .post('/api/v1/matching/decisions')
      .set('Authorization', authHeader(SARAH_ID))
      .send({ targetUserId: STRANGER_ID, decision: 'INTERESTED', mode: 'DATING' })
      .expect(403);

    expect(res.body.errorCode).toBe('FORBIDDEN');
  });

  it('creates atomic Match (userLowId < userHighId) + open Conversation (D5) on mutual INTERESTED, supports unmatch & symmetric blocking', async () => {
    // Notice DAVID_ID > SARAH_ID lexicographically
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      {
        displayName: 'Sarah',
        gender: Gender.WOMAN,
        seekingGenders: [Gender.MAN],
        relationshipMode: RelationshipMode.DATING,
        faithPreference: FaithPreference.WITHOUT_FAITH,
      },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      {
        displayName: 'David',
        gender: Gender.MAN,
        seekingGenders: [Gender.WOMAN],
        relationshipMode: RelationshipMode.DATING,
        faithPreference: FaithPreference.WITH_FAITH,
      },
    );

    // Both receive each other in daily suggestions
    await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions')
      .set('Authorization', authHeader(DAVID_ID))
      .expect(200);

    // Sarah votes INTERESTED -> not mutual yet
    const resSarah = await request(app.getHttpServer())
      .post('/api/v1/matching/decisions')
      .set('Authorization', authHeader(SARAH_ID))
      .send({ targetUserId: DAVID_ID, decision: 'INTERESTED', mode: 'DATING' })
      .expect(201);

    expect(resSarah.body).toEqual({
      decision: 'INTERESTED',
      isMutualMatch: false,
      matchId: null,
      journeyId: null,
      conversationId: null,
    });
    expect(matchCreatedEvents).toHaveLength(0);

    // David votes INTERESTED -> atomic mutual match + open conversation (D5) + MatchCreatedEvent
    const resDavid = await request(app.getHttpServer())
      .post('/api/v1/matching/decisions')
      .set('Authorization', authHeader(DAVID_ID))
      .send({ targetUserId: SARAH_ID, decision: 'INTERESTED', mode: 'DATING' })
      .expect(201);

    expect(resDavid.body.decision).toBe('INTERESTED');
    expect(resDavid.body.isMutualMatch).toBe(true);
    expect(resDavid.body.matchId).toEqual(expect.any(String));
    expect(resDavid.body.conversationId).toEqual(expect.any(String));

    const matchId = resDavid.body.matchId as string;
    const conversationId = resDavid.body.conversationId as string;

    const storedMatch = prismaMock.matches.get(matchId);
    expect(storedMatch?.userLowId).toBe(SARAH_ID);
    expect(storedMatch?.userHighId).toBe(DAVID_ID);
    expect(storedMatch?.status).toBe('ACTIVE');

    const storedConv = prismaMock.conversations.get(conversationId);
    expect(storedConv?.isReadOnly).toBe(false);

    expect(matchCreatedEvents).toHaveLength(1);
    expect(matchCreatedEvents[0].payload).toMatchObject({
      matchId,
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: 'DATING',
    });

    // Both see the match in GET /api/v1/matching/matches
    const matchesRes = await request(app.getHttpServer())
      .get('/api/v1/matching/matches')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(matchesRes.body.items).toHaveLength(1);
    expect(matchesRes.body.items[0]).toMatchObject({
      matchId,
      conversationId,
      effectiveMode: 'DATING',
      status: 'ACTIVE',
      partner: {
        userId: DAVID_ID,
        displayName: 'David',
        faithPreference: 'WITH_FAITH',
      },
    });
    expect(matchesRes.body.items[0].partner.latitude).toBeUndefined();

    // Seed a DuoJourney to verify block closes match + journey + conversation
    const journeyId = '55555555-5555-4555-8555-555555555555';
    prismaMock.duoJourneys.set(journeyId, {
      id: journeyId,
      matchId,
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      mode: 'DATING',
      faithMode: 'WITHOUT_FAITH',
      status: 'ACTIVE',
      currentTierNumber: 1,
      totalTiers: 5,
      startedAt: fixedNow,
      completedAt: null,
      updatedAt: fixedNow,
    });

    // Sarah blocks David -> closes match, journey, conversation and emits AccountBlockedEvent
    const blockRes = await request(app.getHttpServer())
      .post('/api/v1/blocks')
      .set('Authorization', authHeader(SARAH_ID))
      .send({ blockedUserId: DAVID_ID })
      .expect(201);

    expect(blockRes.body).toEqual({
      blockedUserId: DAVID_ID,
      displayName: 'David',
      createdAt: expect.any(String),
    });

    expect(prismaMock.matches.get(matchId)?.status).toBe('BLOCKED');
    expect(prismaMock.duoJourneys.get(journeyId)?.status).toBe('BLOCKED');
    expect(prismaMock.conversations.get(conversationId)?.isReadOnly).toBe(true);
    expect(accountBlockedEvents).toHaveLength(1);
    expect(accountBlockedEvents[0].payload).toEqual({
      blockerUserId: SARAH_ID,
      blockedUserId: DAVID_ID,
      affectedMatchIds: [matchId],
      affectedJourneyIds: [journeyId],
      affectedConversationIds: [conversationId],
    });

    // Symmetric hiding: neither Sarah nor David sees the other in suggestions or matches
    const sarahSuggestionsAfterBlock = await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(sarahSuggestionsAfterBlock.body.items).toHaveLength(0);

    const davidSuggestionsAfterBlock = await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions')
      .set('Authorization', authHeader(DAVID_ID))
      .expect(200);
    expect(davidSuggestionsAfterBlock.body.items).toHaveLength(0);

    const davidMatchesAfterBlock = await request(app.getHttpServer())
      .get('/api/v1/matching/matches')
      .set('Authorization', authHeader(DAVID_ID))
      .expect(200);
    expect(davidMatchesAfterBlock.body.items).toHaveLength(0);

    // GET /api/v1/blocks shows David
    const blocksListRes = await request(app.getHttpServer())
      .get('/api/v1/blocks')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(blocksListRes.body.items).toHaveLength(1);
    expect(blocksListRes.body.items[0].blockedUserId).toBe(DAVID_ID);

    // Duplicate block -> 409 CONFLICT
    await request(app.getHttpServer())
      .post('/api/v1/blocks')
      .set('Authorization', authHeader(SARAH_ID))
      .send({ blockedUserId: DAVID_ID })
      .expect(409);

    // DELETE /api/v1/blocks/:blockedUserId -> 204, does NOT reactivate old match
    await request(app.getHttpServer())
      .delete(`/api/v1/blocks/${DAVID_ID}`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(204);

    expect(prismaMock.matches.get(matchId)?.status).toBe('BLOCKED');

    // Deleting again -> 404 NOT_FOUND
    await request(app.getHttpServer())
      .delete(`/api/v1/blocks/${DAVID_ID}`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(404);
  });

  it('supports POST /api/v1/matching/matches/:matchId/unmatch and emits MatchUnmatchedEvent', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      { relationshipMode: 'BOTH', seekingGenders: [] },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      { relationshipMode: 'BOTH', seekingGenders: [] },
    );

    const matchId = '66666666-6666-4666-8666-666666666666';
    const convId = '77777777-7777-4777-8777-777777777777';
    prismaMock.matches.set(matchId, {
      id: matchId,
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: 'FRIENDSHIP',
      status: 'ACTIVE',
      matchedAt: fixedNow,
      closedAt: null,
      closedById: null,
    });
    prismaMock.conversations.set(convId, {
      id: convId,
      matchId,
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      isReadOnly: false,
      lastMessageAt: null,
      createdAt: fixedNow,
    });

    // Non-participant -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/matching/matches/${matchId}/unmatch`)
      .set('Authorization', authHeader(STRANGER_ID))
      .expect(403);

    // Valid unmatch -> 204
    await request(app.getHttpServer())
      .post(`/api/v1/matching/matches/${matchId}/unmatch`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(204);

    expect(prismaMock.matches.get(matchId)?.status).toBe('UNMATCHED');
    expect(prismaMock.conversations.get(convId)?.isReadOnly).toBe(true);
    expect(matchUnmatchedEvents).toHaveLength(1);
    expect(matchUnmatchedEvents[0].payload).toMatchObject({
      matchId,
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      closedById: SARAH_ID,
    });

    // Invalid UUID -> 400 VALIDATION_ERROR
    const invalidParam = await request(app.getHttpServer())
      .post('/api/v1/matching/matches/not-a-uuid/unmatch')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(400);
    expect(invalidParam.body.errorCode).toBe('VALIDATION_ERROR');
  });

  it('handles concurrent mutual INTERESTED HTTP requests atomically and normalizes uppercase UUIDs', async () => {
    prismaMock.seedUserAndProfile(
      { id: SARAH_ID },
      {
        displayName: 'Sarah',
        gender: Gender.WOMAN,
        seekingGenders: [Gender.MAN],
        relationshipMode: RelationshipMode.DATING,
      },
    );
    prismaMock.seedUserAndProfile(
      { id: DAVID_ID },
      {
        displayName: 'David',
        gender: Gender.MAN,
        seekingGenders: [Gender.WOMAN],
        relationshipMode: RelationshipMode.DATING,
      },
    );

    await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/matching/suggestions')
      .set('Authorization', authHeader(DAVID_ID))
      .expect(200);

    const [sarahHttp, davidHttp] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/matching/decisions')
        .set('Authorization', authHeader(SARAH_ID))
        .send({ targetUserId: DAVID_ID.toUpperCase(), decision: 'INTERESTED', mode: 'DATING' })
        .expect(201),
      request(app.getHttpServer())
        .post('/api/v1/matching/decisions')
        .set('Authorization', authHeader(DAVID_ID))
        .send({ targetUserId: SARAH_ID.toUpperCase(), decision: 'INTERESTED', mode: 'DATING' })
        .expect(201),
    ]);

    const mutualResponses = [sarahHttp.body, davidHttp.body].filter(
      (b: { isMutualMatch: boolean }) => b.isMutualMatch,
    );
    expect(mutualResponses).toHaveLength(1);
    expect(prismaMock.matches.size).toBe(1);
    expect(prismaMock.conversations.size).toBe(1);
    expect(matchCreatedEvents).toHaveLength(1);

    // Block with uppercase UUID normalizes and closes the match
    const blockRes = await request(app.getHttpServer())
      .post('/api/v1/blocks')
      .set('Authorization', authHeader(SARAH_ID))
      .send({ blockedUserId: DAVID_ID.toUpperCase() })
      .expect(201);
    expect(blockRes.body.blockedUserId).toBe(DAVID_ID);
    expect(prismaMock.matches.get(mutualResponses[0].matchId as string)?.status).toBe('BLOCKED');
  });
});
