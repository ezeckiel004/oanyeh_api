import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import {
  AccountRole,
  AccountStatus,
  ConsentType,
  FaithPreference,
  Gender,
  MatchMode,
  MatchStatus,
  RelationshipMode,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { EnvConfig } from '../../src/shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../src/shared/domain/ports/clock.port';
import { MATCH_CREATED_EVENT, MatchCreatedEvent } from '../../src/shared/events/matching.events';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { createTestAccessToken } from '../helpers/jwt.helper';
import { InMemoryJourneyPrismaMock } from './in-memory-journey-prisma';

function collectObjectKeys(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectObjectKeys(item, keys);
    }
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      keys.add(key);
      collectObjectKeys(child, keys);
    }
  }
  return keys;
}

describe('Journey Module HTTP Integration (/api/v1/journeys*)', () => {
  let app: INestApplication;
  let jwtSecret: string;
  let eventEmitter: EventEmitter2;

  const prismaMock = new InMemoryJourneyPrismaMock();
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');
  const fixedClock: IClock = {
    now: () => new Date(fixedNow.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };
  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    onModuleDestroy: jest.fn(),
  };

  const SARAH_ID = '11111111-1111-4111-8111-111111111111';
  const DAVID_ID = '22222222-2222-4222-8222-222222222222';
  const CLAIRE_ID = '33333333-3333-4333-8333-333333333333';
  const STRANGER_ID = '99999999-9999-4999-8999-999999999999';
  const MATCH_ID = '77777777-7777-4777-8777-777777777777';
  const MIXED_MATCH_ID = '88888888-8888-4888-8888-888888888888';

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

  function seedUser(
    userId: string,
    displayName: string,
    faithPreference: FaithPreference,
    grantFaithConsent: boolean,
  ): void {
    prismaMock.users.set(userId, {
      id: userId,
      email: `${displayName.toLowerCase()}@oanyeh.local`,
      birthDate: new Date('1995-05-15T00:00:00.000Z'),
      role: AccountRole.USER,
      status: AccountStatus.ACTIVE,
    });
    prismaMock.profiles.set(userId, {
      userId,
      displayName,
      bio: `Bio de ${displayName}`,
      city: 'Paris',
      countryCode: 'FR',
      latitude: 48.8566,
      longitude: 2.3522,
      searchRadiusKm: 50,
      avatarUrl: null,
      gender: Gender.WOMAN,
      seekingGenders: [Gender.MAN],
      relationshipMode: RelationshipMode.DATING,
      faithPreference,
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY', 'KINDNESS'],
      ageRangeMin: 22,
      ageRangeMax: 40,
      isDiscoverable: true,
    });
    if (grantFaithConsent) {
      prismaMock.consents.push({
        id: `consent-${userId}`,
        userId,
        consentType: ConsentType.SENSITIVE_DATA_FAITH_AND_VALUES,
        policyVersion: '2026-11',
        grantedAt: fixedNow,
        revokedAt: null,
      });
    }
  }

  function seedMatch(
    matchId: string,
    userLowId: string,
    userHighId: string,
    status: MatchStatus = MatchStatus.ACTIVE,
    effectiveMode: MatchMode = MatchMode.DATING,
  ): void {
    prismaMock.matches.set(matchId, {
      id: matchId,
      userLowId,
      userHighId,
      effectiveMode,
      status,
      matchedAt: fixedNow,
    });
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
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    prismaMock.seedPublishedQuestions([1, 2, 3, 4, 5], 5);
  });

  it('rejects unauthenticated requests with 401 across all journey endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/journeys').expect(401);
    await request(app.getHttpServer()).get(`/api/v1/journeys/by-match/${MATCH_ID}`).expect(401);
    await request(app.getHttpServer()).get(`/api/v1/journeys/${MATCH_ID}`).expect(401);
    await request(app.getHttpServer()).get(`/api/v1/journeys/${MATCH_ID}/tiers/1`).expect(401);
  });

  it('initializes 5 tiers (1 IN_PROGRESS, 2..5 LOCKED, >=5 questions/tier) idempotently on MatchCreatedEvent', async () => {
    seedUser(SARAH_ID, 'Sarah', FaithPreference.WITH_FAITH, true);
    seedUser(DAVID_ID, 'David', FaithPreference.WITH_FAITH, true);
    seedMatch(MATCH_ID, SARAH_ID, DAVID_ID);

    const event = new MatchCreatedEvent({
      matchId: MATCH_ID,
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: 'DATING',
      matchedAt: fixedNow,
    });

    await eventEmitter.emitAsync(MATCH_CREATED_EVENT, event);
    // Re-emitting is idempotent
    await eventEmitter.emitAsync(MATCH_CREATED_EVENT, event);

    expect(prismaMock.duoJourneys.size).toBe(1);
    const createdJourney = Array.from(prismaMock.duoJourneys.values())[0];
    expect(createdJourney.totalTiers).toBe(5);
    expect(createdJourney.faithMode).toBe('WITH_FAITH');
    expect(createdJourney.currentTierNumber).toBe(1);

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/journeys')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].journeyId).toBe(createdJourney.id);
    expect(listRes.body.items[0].partner.displayName).toBe('David');
    expect(listRes.body.items[0].partner.distanceKm).toBe(0);
    expect(listRes.body.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    });

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${createdJourney.id.toUpperCase()}`)
      .set('Authorization', authHeader(DAVID_ID))
      .expect(200);

    expect(detailRes.body.totalTiers).toBe(5);
    expect(detailRes.body.tiers).toHaveLength(5);
    expect(detailRes.body.tiers[0].tierNumber).toBe(1);
    expect(detailRes.body.tiers[0].status).toBe('IN_PROGRESS');
    expect(detailRes.body.tiers[0].questionsCount).toBeGreaterThanOrEqual(5);
    for (let idx = 1; idx < 5; idx += 1) {
      expect(detailRes.body.tiers[idx].tierNumber).toBe(idx + 1);
      expect(detailRes.body.tiers[idx].status).toBe('LOCKED');
      expect(detailRes.body.tiers[idx].questionsCount).toBeGreaterThanOrEqual(5);
    }

    const tier1Res = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${createdJourney.id}/tiers/1`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(tier1Res.body.tierNumber).toBe(1);
    expect(tier1Res.body.status).toBe('IN_PROGRESS');
    expect(tier1Res.body.totalQuestions).toBe(5);
    expect(tier1Res.body.questions).toHaveLength(5);
    expect(tier1Res.body.questions[0].promptText).toContain('[FOI]');
  });

  it('initializes journey on demand via GET /by-match/{matchId} and applies R3 WITHOUT_FAITH fallback', async () => {
    seedUser(SARAH_ID, 'Sarah', FaithPreference.WITH_FAITH, true);
    seedUser(CLAIRE_ID, 'Claire', FaithPreference.WITHOUT_FAITH, false);
    seedMatch(MIXED_MATCH_ID, SARAH_ID, CLAIRE_ID, MatchStatus.ACTIVE, MatchMode.FRIENDSHIP);

    const byMatchRes = await request(app.getHttpServer())
      .get(`/api/v1/journeys/by-match/${MIXED_MATCH_ID}`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(byMatchRes.body.faithMode).toBe('WITHOUT_FAITH');
    expect(byMatchRes.body.mode).toBe('FRIENDSHIP');
    expect(byMatchRes.body.tiers).toHaveLength(5);

    const tier1Res = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${byMatchRes.body.journeyId}/tiers/1`)
      .set('Authorization', authHeader(CLAIRE_ID))
      .expect(200);

    expect(tier1Res.body.questions[0].promptText).toContain('[SANS_FOI]');
  });

  it('blocks non-participant with 403 FORBIDDEN on all journey detail and tier endpoints', async () => {
    seedUser(SARAH_ID, 'Sarah', FaithPreference.WITH_FAITH, true);
    seedUser(DAVID_ID, 'David', FaithPreference.WITH_FAITH, true);
    seedUser(STRANGER_ID, 'Stranger', FaithPreference.WITHOUT_FAITH, false);
    seedMatch(MATCH_ID, SARAH_ID, DAVID_ID);

    // Non-participant cannot even trigger by-match
    await request(app.getHttpServer())
      .get(`/api/v1/journeys/by-match/${MATCH_ID}`)
      .set('Authorization', authHeader(STRANGER_ID))
      .expect(403);

    expect(prismaMock.duoJourneys.size).toBe(0);

    const sarahJourney = await request(app.getHttpServer())
      .get(`/api/v1/journeys/by-match/${MATCH_ID}`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    const journeyId = sarahJourney.body.journeyId as string;

    const forbiddenDetail = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}`)
      .set('Authorization', authHeader(STRANGER_ID))
      .expect(403);
    expect(forbiddenDetail.body.errorCode).toBe('FORBIDDEN');

    const forbiddenTier1 = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/1`)
      .set('Authorization', authHeader(STRANGER_ID))
      .expect(403);
    expect(forbiddenTier1.body.errorCode).toBe('FORBIDDEN');

    const forbiddenTier2 = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/2`)
      .set('Authorization', authHeader(STRANGER_ID))
      .expect(403);
    expect(forbiddenTier2.body.errorCode).toBe('FORBIDDEN');
  });

  it('blocks access to locked tier 2..5 with 403 TIER_LOCKED (R2) and validates tierNumber bounds', async () => {
    seedUser(SARAH_ID, 'Sarah', FaithPreference.WITHOUT_FAITH, false);
    seedUser(DAVID_ID, 'David', FaithPreference.WITHOUT_FAITH, false);
    seedMatch(MATCH_ID, SARAH_ID, DAVID_ID);

    const res = await request(app.getHttpServer())
      .get(`/api/v1/journeys/by-match/${MATCH_ID}`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    const journeyId = res.body.journeyId as string;

    for (const lockedTier of [2, 3, 4, 5]) {
      const lockedRes = await request(app.getHttpServer())
        .get(`/api/v1/journeys/${journeyId}/tiers/${lockedTier}`)
        .set('Authorization', authHeader(SARAH_ID))
        .expect(403);
      expect(lockedRes.body.errorCode).toBe('TIER_LOCKED');
    }

    await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/0`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/6`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/abc`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(400);
  });

  it('strictly enforces R1: never exposes partnerAnswer anywhere even when tier is COMPLETED (isRevealed=true)', async () => {
    seedUser(SARAH_ID, 'Sarah', FaithPreference.WITHOUT_FAITH, false);
    seedUser(DAVID_ID, 'David', FaithPreference.WITHOUT_FAITH, false);
    seedMatch(MATCH_ID, SARAH_ID, DAVID_ID);

    const journeyRes = await request(app.getHttpServer())
      .get(`/api/v1/journeys/by-match/${MATCH_ID}`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    const journeyId = journeyRes.body.journeyId as string;
    const tier1 = Array.from(prismaMock.tierProgresses.values()).find(
      (t) => t.journeyId === journeyId && t.tierNumber === 1,
    )!;
    const tier1Questions = Array.from(prismaMock.journeyQuestions.values())
      .filter((jq) => jq.tierProgressId === tier1.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    // Both participants answer all 5 questions and tier 1 becomes COMPLETED (isRevealed=true)
    const DAVID_SECRET_TEXT = 'REPONSE_SECRETE_DE_DAVID_JAMAIS_EXPOSER_ICI';
    const SARAH_OWN_TEXT = 'MA_PROPRE_REPONSE_SARAH';
    for (const jq of tier1Questions) {
      prismaMock.journeyAnswers.push({
        id: `sarah-ans-${jq.orderIndex}`,
        journeyId,
        tierProgressId: tier1.id,
        journeyQuestionId: jq.id,
        authorUserId: SARAH_ID,
        selectedOptionKey: 'OPTION_1',
        textResponse: SARAH_OWN_TEXT,
        submittedAt: fixedNow,
      });
      prismaMock.journeyAnswers.push({
        id: `david-ans-${jq.orderIndex}`,
        journeyId,
        tierProgressId: tier1.id,
        journeyQuestionId: jq.id,
        authorUserId: DAVID_ID,
        selectedOptionKey: 'OPTION_2',
        textResponse: DAVID_SECRET_TEXT,
        submittedAt: fixedNow,
      });
    }
    tier1.status = 'COMPLETED';
    tier1.completedAt = fixedNow;
    prismaMock.tierSummaries.set('summary-1', {
      id: 'summary-1',
      tierProgressId: tier1.id,
      journeyId,
      tierNumber: 1,
      status: 'READY',
    });

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/journeys')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    const tierRes = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/1`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(tierRes.body.isRevealed).toBe(true);
    expect(tierRes.body.summaryAvailable).toBe(true);
    expect(tierRes.body.myAnsweredCount).toBe(5);
    expect(tierRes.body.partnerAnsweredCount).toBe(5);
    expect(tierRes.body.questions[0].partnerHasAnswered).toBe(true);
    expect(tierRes.body.questions[0].myAnswer.textResponse).toBe(SARAH_OWN_TEXT);
    expect(tierRes.body.questions[0].myAnswer.selectedOptionKey).toBe('OPTION_1');

    // Assert NO partnerAnswer key and NO David answer text leaks across any response
    for (const payload of [listRes.body, detailRes.body, tierRes.body]) {
      const keys = collectObjectKeys(payload);
      expect(keys.has('partnerAnswer')).toBe(false);
      expect(JSON.stringify(payload)).not.toContain(DAVID_SECRET_TEXT);
    }
  });

  it('handles MatchCreatedListener failure gracefully without crashing MatchCreatedEvent', async () => {
    // Missing published questions for tier 5 -> InitializeJourneyUseCase throws, listener logs and swallows
    prismaMock.questions.clear();
    seedUser(SARAH_ID, 'Sarah', FaithPreference.WITHOUT_FAITH, false);
    seedUser(DAVID_ID, 'David', FaithPreference.WITHOUT_FAITH, false);
    seedMatch(MATCH_ID, SARAH_ID, DAVID_ID);

    await expect(
      eventEmitter.emitAsync(
        MATCH_CREATED_EVENT,
        new MatchCreatedEvent({
          matchId: MATCH_ID,
          userLowId: SARAH_ID,
          userHighId: DAVID_ID,
          effectiveMode: 'DATING',
          matchedAt: fixedNow,
        }),
      ),
    ).resolves.not.toThrow();
    expect(prismaMock.duoJourneys.size).toBe(0);
  });
});
