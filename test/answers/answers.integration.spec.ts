import { getQueueToken } from '@nestjs/bullmq';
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
import {
  JOURNEY_PARTNER_ANSWERED_EVENT,
  JOURNEY_TIER_REVEALED_EVENT,
  JourneyPartnerAnsweredEvent,
  JourneyTierRevealedEvent,
} from '../../src/shared/events/journey.events';
import { MATCH_CREATED_EVENT, MatchCreatedEvent } from '../../src/shared/events/matching.events';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { JOB_NAMES, QUEUE_NAMES } from '../../src/shared/infrastructure/queues/queue-names';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { createTestAccessToken } from '../helpers/jwt.helper';
import { InMemoryAnswersPrismaMock } from './in-memory-answers-prisma';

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

describe('Answers Module HTTP Integration (/api/v1/journeys/.../answer & /revelation — R1 & R2)', () => {
  let app: INestApplication;
  let jwtSecret: string;
  let eventEmitter: EventEmitter2;

  const prismaMock = new InMemoryAnswersPrismaMock();
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');
  const fixedClock: IClock = {
    now: () => new Date(fixedNow.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };
  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    onModuleDestroy: jest.fn(),
  };
  const summaryQueueMock = {
    add: jest.fn().mockResolvedValue({ id: 'bull-job-1' }),
    close: jest.fn().mockResolvedValue(undefined),
  };

  const partnerAnsweredEvents: JourneyPartnerAnsweredEvent[] = [];
  const tierRevealedEvents: JourneyTierRevealedEvent[] = [];

  const SARAH_ID = '11111111-1111-4111-8111-111111111111';
  const DAVID_ID = '22222222-2222-4222-8222-222222222222';
  const STRANGER_ID = '99999999-9999-4999-8999-999999999999';
  const MATCH_ID = '77777777-7777-4777-8777-777777777777';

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
    faithPreference: FaithPreference = FaithPreference.WITHOUT_FAITH,
    grantFaithConsent = false,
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

  async function seedActiveJourney(): Promise<string> {
    seedUser(SARAH_ID, 'Sarah');
    seedUser(DAVID_ID, 'David');
    seedUser(STRANGER_ID, 'Stranger');
    prismaMock.matches.set(MATCH_ID, {
      id: MATCH_ID,
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: MatchMode.DATING,
      status: MatchStatus.ACTIVE,
      matchedAt: fixedNow,
    });

    await eventEmitter.emitAsync(
      MATCH_CREATED_EVENT,
      new MatchCreatedEvent({
        matchId: MATCH_ID,
        userLowId: SARAH_ID,
        userHighId: DAVID_ID,
        effectiveMode: 'DATING',
        matchedAt: fixedNow,
      }),
    );

    const journey = Array.from(prismaMock.duoJourneys.values())[0];
    // Ensure tiers 2, 3, and 30 have 10 JourneyQuestions in-memory so locked-tier, daily-limit & final-tier tests have questions ready
    for (const extraTierNum of [2, 3, 30]) {
      const tierRow = Array.from(prismaMock.tierProgresses.values()).find(
        (t) => t.journeyId === journey.id && t.tierNumber === extraTierNum,
      );
      if (tierRow) {
        prismaMock.seedPublishedQuestions([extraTierNum], 10);
        const tierQs = Array.from(prismaMock.questions.values())
          .filter((q) => q.tierNumber === extraTierNum)
          .sort((a, b) => a.code.localeCompare(b.code));
        tierQs.forEach((q, idx) => {
          const jqId = `111100${String(extraTierNum).padStart(2, '0')}-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`;
          prismaMock.journeyQuestions.set(jqId, {
            id: jqId,
            tierProgressId: tierRow.id,
            questionId: q.id,
            orderIndex: idx + 1,
          });
        });
      }
    }
    return journey.id;
  }

  function getTierQuestionPayload(
    questionType: string,
    textValue: string,
  ): Record<string, unknown> {
    if (questionType === 'OPEN_TEXT') {
      return { textResponse: textValue };
    }
    if (questionType === 'SINGLE_CHOICE') {
      return { selectedOptionKey: 'OPTION_1' };
    }
    return { selectedOptionKey: 'OPTION_1', textResponse: textValue };
  }

  function getTierQuestionsSorted(journeyId: string, tierNumber: number) {
    const tier = Array.from(prismaMock.tierProgresses.values()).find(
      (t) => t.journeyId === journeyId && t.tierNumber === tierNumber,
    )!;
    return Array.from(prismaMock.journeyQuestions.values())
      .filter((jq) => jq.tierProgressId === tier.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((jq) => ({
        journeyQuestionId: jq.id,
        orderIndex: jq.orderIndex,
        questionType: prismaMock.questions.get(jq.questionId)!.questionType,
      }));
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue(redisMock)
      .overrideProvider(getQueueToken(QUEUE_NAMES.SUMMARY_GENERATION))
      .useValue(summaryQueueMock)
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

    eventEmitter.on(JOURNEY_PARTNER_ANSWERED_EVENT, (event: JourneyPartnerAnsweredEvent) => {
      partnerAnsweredEvents.push(event);
    });
    eventEmitter.on(JOURNEY_TIER_REVEALED_EVENT, (event: JourneyTierRevealedEvent) => {
      tierRevealedEvents.push(event);
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    prismaMock.seedPublishedQuestions([1, 2, 3, 4, 5], 10);
    summaryQueueMock.add.mockClear();
    partnerAnsweredEvents.length = 0;
    tierRevealedEvents.length = 0;
  });

  it('rejects unauthenticated requests with 401 and invalid params with 400', async () => {
    const journeyId = await seedActiveJourney();
    const t1Questions = getTierQuestionsSorted(journeyId, 1);
    const qId = t1Questions[0].journeyQuestionId;

    await request(app.getHttpServer())
      .post(`/api/v1/journeys/${journeyId}/tiers/1/questions/${qId}/answer`)
      .send({ selectedOptionKey: 'OPTION_1' })
      .expect(401);

    await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
      .expect(401);

    await request(app.getHttpServer())
      .post(`/api/v1/journeys/not-a-uuid/tiers/1/questions/${qId}/answer`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ selectedOptionKey: 'OPTION_1' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/journeys/${journeyId}/tiers/0/questions/${qId}/answer`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ selectedOptionKey: 'OPTION_1' })
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/31/revelation`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(400);
  });

  it('enforces R1 & R2 across full progression: 10/10 + 0/10 -> 403, 10/10 + 9/10 -> 403, 10/10 + 10/10 -> 200 & tier 2 unlocked', async () => {
    const journeyId = await seedActiveJourney();
    const t1Questions = getTierQuestionsSorted(journeyId, 1);
    const t2Questions = getTierQuestionsSorted(journeyId, 2);

    // Non-participant rejected with 403 FORBIDDEN
    const strangerAnswerRes = await request(app.getHttpServer())
      .post(
        `/api/v1/journeys/${journeyId}/tiers/1/questions/${t1Questions[0].journeyQuestionId}/answer`,
      )
      .set('Authorization', authHeader(STRANGER_ID))
      .send({ selectedOptionKey: 'OPTION_1' })
      .expect(403);
    expect(strangerAnswerRes.body.errorCode).toBe('FORBIDDEN');

    const strangerRevRes = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
      .set('Authorization', authHeader(STRANGER_ID))
      .expect(403);
    expect(strangerRevRes.body.errorCode).toBe('FORBIDDEN');

    // R2: Submitting on LOCKED tier 2 -> 403 TIER_LOCKED
    const lockedRes = await request(app.getHttpServer())
      .post(
        `/api/v1/journeys/${journeyId}/tiers/2/questions/${t2Questions[0].journeyQuestionId}/answer`,
      )
      .set('Authorization', authHeader(SARAH_ID))
      .send({ selectedOptionKey: 'OPTION_1' })
      .expect(403);
    expect(lockedRes.body.errorCode).toBe('TIER_LOCKED');

    // Sarah answers 10/10 on tier 1
    const SARAH_SECRET = 'REPONSE_CONFIDENTIELLE_SARAH_R1';
    for (let i = 0; i < 10; i += 1) {
      const q = t1Questions[i];
      const payload = getTierQuestionPayload(q.questionType, `${SARAH_SECRET}_${i + 1}`);
      const res = await request(app.getHttpServer())
        .post(
          `/api/v1/journeys/${journeyId.toUpperCase()}/tiers/1/questions/${q.journeyQuestionId.toUpperCase()}/answer`,
        )
        .set('Authorization', authHeader(SARAH_ID))
        .set('X-Request-Id', `req-sarah-${i + 1}`)
        .send(payload)
        .expect(201);

      expect(res.body.tierNumber).toBe(1);
      expect(res.body.tierStatus).toBe('IN_PROGRESS');
      expect(res.body.myAnsweredCount).toBe(i + 1);
      expect(res.body.totalQuestions).toBe(10);
      expect(res.body.justRevealed).toBe(false);
      expect(res.body.nextTierUnlocked).toBe(false);
      expect(res.body.unlockedTierNumber).toBeNull();
      expect(collectObjectKeys(res.body).has('partnerAnswer')).toBe(false);
    }

    // Duplicate answer by Sarah on Q1 -> 409 ALREADY_ANSWERED
    const dupRes = await request(app.getHttpServer())
      .post(
        `/api/v1/journeys/${journeyId}/tiers/1/questions/${t1Questions[0].journeyQuestionId}/answer`,
      )
      .set('Authorization', authHeader(SARAH_ID))
      .send({ selectedOptionKey: 'OPTION_1' })
      .expect(409);
    expect(dupRes.body.errorCode).toBe('ALREADY_ANSWERED');

    // 10/10 + 0/10 -> GET /revelation returns 403 TIER_NOT_REVEALED for both A and B
    for (const userId of [SARAH_ID, DAVID_ID]) {
      const rev0 = await request(app.getHttpServer())
        .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
        .set('Authorization', authHeader(userId))
        .expect(403);
      expect(rev0.body.errorCode).toBe('TIER_NOT_REVEALED');
    }

    // GET /journeys/:id/tiers/1 as David never exposes Sarah's answers
    const davidTier1View = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/1`)
      .set('Authorization', authHeader(DAVID_ID))
      .expect(200);
    expect(davidTier1View.body.isRevealed).toBe(false);
    expect(davidTier1View.body.partnerAnsweredCount).toBe(10);
    expect(collectObjectKeys(davidTier1View.body).has('partnerAnswer')).toBe(false);
    expect(JSON.stringify(davidTier1View.body)).not.toContain(SARAH_SECRET);

    // Events emitted so far: 10 JourneyPartnerAnsweredEvent with zero answer text, 0 TierRevealed
    expect(partnerAnsweredEvents).toHaveLength(10);
    expect(tierRevealedEvents).toHaveLength(0);
    expect(JSON.stringify(partnerAnsweredEvents)).not.toContain(SARAH_SECRET);
    expect(partnerAnsweredEvents[9].payload.actorCompletedTier).toBe(true);

    // David answers 9/10 on tier 1
    const DAVID_SECRET = 'REPONSE_CONFIDENTIELLE_DAVID_R1';
    for (let i = 0; i < 9; i += 1) {
      const q = t1Questions[i];
      const payload = getTierQuestionPayload(q.questionType, `${DAVID_SECRET}_${i + 1}`);
      const res = await request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/1/questions/${q.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(DAVID_ID))
        .send(payload)
        .expect(201);
      expect(res.body.justRevealed).toBe(false);
    }

    // 10/10 + 9/10 -> GET /revelation STILL returns 403 TIER_NOT_REVEALED for both A and B
    for (const userId of [SARAH_ID, DAVID_ID]) {
      const rev4 = await request(app.getHttpServer())
        .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
        .set('Authorization', authHeader(userId))
        .expect(403);
      expect(rev4.body.errorCode).toBe('TIER_NOT_REVEALED');
    }
    expect(summaryQueueMock.add).not.toHaveBeenCalled();

    // David submits 10/10 -> triggers atomic revelation + unlocks tier 2 + creates TierSummary PENDING + enqueues summary.generate
    const lastQ = t1Questions[9];
    const finalSubmitRes = await request(app.getHttpServer())
      .post(`/api/v1/journeys/${journeyId}/tiers/1/questions/${lastQ.journeyQuestionId}/answer`)
      .set('Authorization', authHeader(DAVID_ID))
      .set('X-Request-Id', 'req-reveal-1')
      .send(getTierQuestionPayload(lastQ.questionType, `${DAVID_SECRET}_10`))
      .expect(201);

    expect(finalSubmitRes.body.tierStatus).toBe('COMPLETED');
    expect(finalSubmitRes.body.myAnsweredCount).toBe(10);
    expect(finalSubmitRes.body.justRevealed).toBe(true);
    expect(finalSubmitRes.body.nextTierUnlocked).toBe(true);
    expect(finalSubmitRes.body.unlockedTierNumber).toBe(2);
    expect(collectObjectKeys(finalSubmitRes.body).has('partnerAnswer')).toBe(false);
    expect(JSON.stringify(finalSubmitRes.body)).not.toContain(SARAH_SECRET);

    // BullMQ summary.generate enqueued once + TierSummary PENDING persisted + JourneyTierRevealedEvent emitted once
    expect(summaryQueueMock.add).toHaveBeenCalledTimes(1);
    expect(summaryQueueMock.add).toHaveBeenCalledWith(
      JOB_NAMES.GENERATE_TIER_SUMMARY,
      expect.objectContaining({
        journeyId,
        tierNumber: 1,
        correlationId: 'req-reveal-1',
      }),
      expect.any(Object),
    );
    expect(prismaMock.tierSummaries.size).toBe(1);
    const createdSummary = Array.from(prismaMock.tierSummaries.values())[0];
    expect(createdSummary.status).toBe('PENDING');
    expect(createdSummary.tierNumber).toBe(1);

    expect(tierRevealedEvents).toHaveLength(1);
    expect(tierRevealedEvents[0].payload).toMatchObject({
      journeyId,
      tierNumber: 1,
      unlockedTierNumber: 2,
      journeyCompleted: false,
    });

    // GET /revelation returns 200 with both Sarah and David answers
    const revSarah = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(revSarah.body.tierNumber).toBe(1);
    expect(revSarah.body.nextTierUnlocked).toBe(true);
    expect(revSarah.body.nextTierNumber).toBe(2);
    expect(revSarah.body.items).toHaveLength(10);
    expect(revSarah.body.items[9].myAnswer.textResponse).toBe(`${SARAH_SECRET}_10`);
    expect(revSarah.body.items[9].partnerAnswer.textResponse).toBe(`${DAVID_SECRET}_10`);

    const revDavid = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
      .set('Authorization', authHeader(DAVID_ID))
      .expect(200);
    expect(revDavid.body.items[9].myAnswer.textResponse).toBe(`${DAVID_SECRET}_10`);
    expect(revDavid.body.items[9].partnerAnswer.textResponse).toBe(`${SARAH_SECRET}_10`);

    // R2: Submitting on COMPLETED tier 1 -> 409 TIER_ALREADY_COMPLETED
    const completedRes = await request(app.getHttpServer())
      .post(
        `/api/v1/journeys/${journeyId}/tiers/1/questions/${t1Questions[0].journeyQuestionId}/answer`,
      )
      .set('Authorization', authHeader(SARAH_ID))
      .send({ selectedOptionKey: 'OPTION_1' })
      .expect(409);
    expect(completedRes.body.errorCode).toBe('TIER_ALREADY_COMPLETED');

    // Tier 2 is now unlocked (IN_PROGRESS)
    const tier2View = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/2`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(tier2View.body.status).toBe('IN_PROGRESS');
  });

  it('handles concurrent Promise.all submission of 10th answer from A and B with exactly ONE revelation and ONE summary job', async () => {
    const journeyId = await seedActiveJourney();
    const t1Questions = getTierQuestionsSorted(journeyId, 1);

    // Put both Sarah and David at 9/10 on tier 1
    for (let i = 0; i < 9; i += 1) {
      const q = t1Questions[i];
      await request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/1/questions/${q.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(SARAH_ID))
        .send(getTierQuestionPayload(q.questionType, `Sarah-${i + 1}`))
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/1/questions/${q.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(DAVID_ID))
        .send(getTierQuestionPayload(q.questionType, `David-${i + 1}`))
        .expect(201);
    }

    summaryQueueMock.add.mockClear();
    tierRevealedEvents.length = 0;

    // Concurrent 10th answer from BOTH A and B via Promise.all
    const q10 = t1Questions[9];
    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/1/questions/${q10.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(SARAH_ID))
        .send(getTierQuestionPayload(q10.questionType, 'Sarah-10-concurrent')),
      request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/1/questions/${q10.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(DAVID_ID))
        .send(getTierQuestionPayload(q10.questionType, 'David-10-concurrent')),
    ]);

    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);

    const revealedResponses = [resA.body, resB.body].filter((b) => b.justRevealed === true);
    const nonRevealedResponses = [resA.body, resB.body].filter((b) => b.justRevealed === false);

    expect(revealedResponses).toHaveLength(1);
    expect(nonRevealedResponses).toHaveLength(1);
    expect(revealedResponses[0].tierStatus).toBe('COMPLETED');
    expect(revealedResponses[0].nextTierUnlocked).toBe(true);
    expect(revealedResponses[0].unlockedTierNumber).toBe(2);

    // Exactly ONE TierSummary, ONE BullMQ job, ONE JourneyTierRevealedEvent
    expect(prismaMock.tierSummaries.size).toBe(1);
    expect(summaryQueueMock.add).toHaveBeenCalledTimes(1);
    expect(tierRevealedEvents).toHaveLength(1);

    // Tier 2 is now IN_PROGRESS
    const tier2 = Array.from(prismaMock.tierProgresses.values()).find(
      (t) => t.journeyId === journeyId && t.tierNumber === 2,
    )!;
    expect(tier2.status).toBe('IN_PROGRESS');
  });

  it('completes DuoJourney when tier 30 (final tier) is completed by both participants', async () => {
    const journeyId = await seedActiveJourney();

    // Fast-forward tiers 1..29 to COMPLETED (old date so daily limit not hit) and tier 30 to IN_PROGRESS
    const pastDate = new Date('2026-11-20T12:00:00.000Z');
    for (const tier of prismaMock.tierProgresses.values()) {
      if (tier.journeyId === journeyId && tier.tierNumber < 30) {
        tier.status = 'COMPLETED';
        tier.completedAt = pastDate;
      } else if (tier.journeyId === journeyId && tier.tierNumber === 30) {
        tier.status = 'IN_PROGRESS';
        tier.unlockedAt = fixedNow;
      }
    }
    const journey = prismaMock.duoJourneys.get(journeyId)!;
    journey.currentTierNumber = 30;

    const t30Questions = getTierQuestionsSorted(journeyId, 30);
    for (let i = 0; i < 10; i += 1) {
      const q = t30Questions[i];
      await request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/30/questions/${q.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(SARAH_ID))
        .send(getTierQuestionPayload(q.questionType, `Sarah-T30-${i + 1}`))
        .expect(201);
    }

    for (let i = 0; i < 9; i += 1) {
      const q = t30Questions[i];
      await request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/30/questions/${q.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(DAVID_ID))
        .send(getTierQuestionPayload(q.questionType, `David-T30-${i + 1}`))
        .expect(201);
    }

    const lastQ30 = t30Questions[9];
    const finalRes = await request(app.getHttpServer())
      .post(`/api/v1/journeys/${journeyId}/tiers/30/questions/${lastQ30.journeyQuestionId}/answer`)
      .set('Authorization', authHeader(DAVID_ID))
      .send(getTierQuestionPayload(lastQ30.questionType, 'David-T30-10'))
      .expect(201);

    expect(finalRes.body.justRevealed).toBe(true);
    expect(finalRes.body.tierStatus).toBe('COMPLETED');
    expect(finalRes.body.nextTierUnlocked).toBe(false);
    expect(finalRes.body.unlockedTierNumber).toBeNull();

    expect(prismaMock.duoJourneys.get(journeyId)?.status).toBe('COMPLETED');
    expect(tierRevealedEvents).toHaveLength(1);
    expect(tierRevealedEvents[0].payload.journeyCompleted).toBe(true);
    expect(tierRevealedEvents[0].payload.unlockedTierNumber).toBeNull();

    const rev30 = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/30/revelation`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(rev30.body.nextTierUnlocked).toBe(false);
    expect(rev30.body.nextTierNumber).toBeNull();
    expect(rev30.body.items).toHaveLength(10);
  });

  it('enforces the 2-tiers-per-day UTC midnight limit: completing 2nd tier today defers tier 3 unlock until midnight UTC', async () => {
    const journeyId = await seedActiveJourney();
    // Simulate tier 1 already completed earlier today (UTC)
    for (const tier of prismaMock.tierProgresses.values()) {
      if (tier.journeyId === journeyId && tier.tierNumber === 1) {
        tier.status = 'COMPLETED';
        tier.completedAt = new Date('2026-11-28T08:00:00.000Z');
      } else if (tier.journeyId === journeyId && tier.tierNumber === 2) {
        tier.status = 'IN_PROGRESS';
        tier.unlockedAt = fixedNow;
      }
    }
    const journey = prismaMock.duoJourneys.get(journeyId)!;
    journey.currentTierNumber = 2;

    const t2Questions = getTierQuestionsSorted(journeyId, 2);
    for (let i = 0; i < 10; i += 1) {
      const q = t2Questions[i];
      await request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/2/questions/${q.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(SARAH_ID))
        .send(getTierQuestionPayload(q.questionType, `Sarah-T2-${i + 1}`))
        .expect(201);
    }
    for (let i = 0; i < 9; i += 1) {
      const q = t2Questions[i];
      await request(app.getHttpServer())
        .post(`/api/v1/journeys/${journeyId}/tiers/2/questions/${q.journeyQuestionId}/answer`)
        .set('Authorization', authHeader(DAVID_ID))
        .send(getTierQuestionPayload(q.questionType, `David-T2-${i + 1}`))
        .expect(201);
    }

    const lastQ2 = t2Questions[9];
    const limitRes = await request(app.getHttpServer())
      .post(`/api/v1/journeys/${journeyId}/tiers/2/questions/${lastQ2.journeyQuestionId}/answer`)
      .set('Authorization', authHeader(DAVID_ID))
      .send(getTierQuestionPayload(lastQ2.questionType, 'David-T2-10'))
      .expect(201);

    expect(limitRes.body.justRevealed).toBe(true);
    expect(limitRes.body.nextTierUnlocked).toBe(false);
    expect(limitRes.body.unlockedTierNumber).toBeNull();
    expect(limitRes.body.nextTierAvailableAt).toBe('2026-11-29T00:00:00.000Z');

    const tier3DetailRes = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${journeyId}/tiers/3`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(403);
    expect(tier3DetailRes.body.errorCode).toBe('DAILY_TIER_LIMIT_REACHED');
  });
});
