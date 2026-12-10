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
  JourneyStatus,
  QuestionCategory,
  QuestionType,
  SummarySource,
  SummaryStatus,
  TierStatus,
} from '@prisma/client';
import { Job } from 'bullmq';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { GenerateTierSummaryUseCase } from '../../src/modules/summary/application/use-cases/generate-tier-summary.use-case';
import { IAiSummaryPort } from '../../src/modules/summary/domain/ports/ai-summary.port';
import {
  SummaryGenerateJobData,
  SummaryGenerationProcessor,
} from '../../src/modules/summary/infrastructure/processors/summary-generation.processor';
import { AI_SUMMARY_PORT } from '../../src/modules/summary/infrastructure/summary.tokens';
import { EnvConfig } from '../../src/shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../src/shared/domain/ports/clock.port';
import { SUMMARY_READY_EVENT, SummaryReadyEvent } from '../../src/shared/events/summary.events';
import { PiiRedactingLogger } from '../../src/shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { JOB_NAMES, QUEUE_NAMES } from '../../src/shared/infrastructure/queues/queue-names';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { createTestAccessToken } from '../helpers/jwt.helper';
import { InMemorySummaryPrismaMock } from './in-memory-summary-prisma';

describe('Summary Module HTTP + Worker Integration (/api/v1/journeys/.../summary — R1, R5, R7, D3)', () => {
  let app: INestApplication;
  let jwtSecret: string;
  let eventEmitter: EventEmitter2;
  let processor: SummaryGenerationProcessor;

  const prismaMock = new InMemorySummaryPrismaMock();
  const fixedNow = new Date('2026-11-28T15:00:00.000Z');
  const fixedClock: IClock = {
    now: () => new Date(fixedNow.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };
  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    getClient: jest.fn().mockReturnValue(null),
    onModuleDestroy: jest.fn(),
  };
  const summaryQueueMock = {
    add: jest.fn().mockResolvedValue({ id: 'bull-job-1' }),
    close: jest.fn().mockResolvedValue(undefined),
  };

  const mockAiSummaryPort: IAiSummaryPort & { generateSummary: jest.Mock } = {
    source: 'AI_EXTERNAL',
    generateSummary: jest.fn(),
  };

  const summaryReadyEvents: SummaryReadyEvent[] = [];

  const SARAH_ID = '11111111-1111-4111-8111-111111111111';
  const DAVID_ID = '22222222-2222-4222-8222-222222222222';
  const STRANGER_ID = '99999999-9999-4999-8999-999999999999';
  const JOURNEY_ID = '33333333-3333-4333-8333-333333333333';
  const TIER_1_ID = '44444444-4444-4444-8444-444444444444';
  const TIER_2_ID = '55555555-5555-4555-8555-555555555555';
  const SUMMARY_1_ID = '66666666-6666-4666-8666-666666666666';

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

  function seedJourneyAndTier(options: {
    tier1Status: TierStatus;
    tier2Status?: TierStatus;
    withPendingSummary?: boolean;
    consentA?: boolean;
    consentB?: boolean;
  }): void {
    prismaMock.duoJourneys.set(JOURNEY_ID, {
      id: JOURNEY_ID,
      matchId: '77777777-7777-4777-8777-777777777777',
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      faithMode: FaithPreference.WITHOUT_FAITH,
      status: JourneyStatus.ACTIVE,
      currentTierNumber: options.tier1Status === TierStatus.COMPLETED ? 2 : 1,
      totalTiers: 5,
    });

    prismaMock.tierProgresses.set(TIER_1_ID, {
      id: TIER_1_ID,
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      status: options.tier1Status,
      questionsCount: 5,
      unlockedAt: fixedNow,
      completedAt: options.tier1Status === TierStatus.COMPLETED ? fixedNow : null,
    });

    prismaMock.tierProgresses.set(TIER_2_ID, {
      id: TIER_2_ID,
      journeyId: JOURNEY_ID,
      tierNumber: 2,
      status: options.tier2Status ?? TierStatus.LOCKED,
      questionsCount: 5,
      unlockedAt: null,
      completedAt: null,
    });

    for (let i = 1; i <= 5; i += 1) {
      const qId = `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${i}`;
      const jqId = `bbbbbbbb-bbbb-4bbb-8bbb-00000000000${i}`;
      prismaMock.questions.set(qId, {
        id: qId,
        tierNumber: 1,
        category: i % 2 === 0 ? QuestionCategory.COMMUNICATION : QuestionCategory.VALUES,
        questionType: QuestionType.CHOICE_WITH_NOTE,
        variants: [
          {
            id: `var-${i}`,
            questionId: qId,
            faithMode: FaithPreference.WITHOUT_FAITH,
            promptText: `Question ${i} du palier 1`,
            options: [
              {
                id: `opt1-${i}`,
                variantId: `var-${i}`,
                optionKey: 'OPT_A',
                label: 'Dialogue',
                orderIndex: 1,
              },
              {
                id: `opt2-${i}`,
                variantId: `var-${i}`,
                optionKey: 'OPT_B',
                label: 'Calme',
                orderIndex: 2,
              },
            ],
          },
        ],
      });
      prismaMock.journeyQuestions.set(jqId, {
        id: jqId,
        tierProgressId: TIER_1_ID,
        questionId: qId,
        orderIndex: i,
      });

      prismaMock.journeyAnswers.set(`ans-a-${i}`, {
        id: `ans-a-${i}`,
        journeyId: JOURNEY_ID,
        tierProgressId: TIER_1_ID,
        journeyQuestionId: jqId,
        authorUserId: SARAH_ID,
        selectedOptionKey: 'OPT_A',
        textResponse: `Réponse personnelle de Sarah #${i}`,
        submittedAt: fixedNow,
      });

      if (options.tier1Status === TierStatus.COMPLETED) {
        prismaMock.journeyAnswers.set(`ans-b-${i}`, {
          id: `ans-b-${i}`,
          journeyId: JOURNEY_ID,
          tierProgressId: TIER_1_ID,
          journeyQuestionId: jqId,
          authorUserId: DAVID_ID,
          selectedOptionKey: i <= 4 ? 'OPT_A' : 'OPT_B',
          textResponse: `Réponse personnelle de David #${i}`,
          submittedAt: fixedNow,
        });
      }
    }

    if (options.withPendingSummary) {
      prismaMock.tierSummaries.set(SUMMARY_1_ID, {
        id: SUMMARY_1_ID,
        tierProgressId: TIER_1_ID,
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        status: SummaryStatus.PENDING,
        source: SummarySource.HEURISTIC_FALLBACK,
        headline: null,
        summaryText: null,
        sharedPoints: [],
        topicsToExplore: [],
        suggestedIcebreakers: [],
        convergencePercentage: null,
        failureReason: null,
        generatedAt: null,
        createdAt: fixedNow,
        updatedAt: fixedNow,
      });
    }

    if (options.consentA !== false) {
      prismaMock.userConsents.push({
        id: 'consent-a',
        userId: SARAH_ID,
        consentType: ConsentType.AI_SUMMARY_PROCESSING,
        policyVersion: '2026-11',
        grantedAt: fixedNow,
        revokedAt: null,
      });
    }
    if (options.consentB !== false) {
      prismaMock.userConsents.push({
        id: 'consent-b',
        userId: DAVID_ID,
        consentType: ConsentType.AI_SUMMARY_PROCESSING,
        policyVersion: '2026-11',
        grantedAt: fixedNow,
        revokedAt: null,
      });
    }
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
      .overrideProvider(AI_SUMMARY_PORT)
      .useValue(mockAiSummaryPort)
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
    const generateUseCase = moduleRef.get(GenerateTierSummaryUseCase);
    const logger = moduleRef.get(PiiRedactingLogger);
    processor = new SummaryGenerationProcessor(generateUseCase, logger);

    eventEmitter.on(SUMMARY_READY_EVENT, (event: SummaryReadyEvent) => {
      summaryReadyEvents.push(event);
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    summaryReadyEvents.length = 0;
    jest.clearAllMocks();
  });

  it('requires authentication and validates UUID/tierNumber params', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/1/summary`)
      .expect(401);

    const invalidUuid = await request(app.getHttpServer())
      .get('/api/v1/journeys/not-a-uuid/tiers/1/summary')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(400);
    expect(invalidUuid.body.errorCode).toBe('VALIDATION_ERROR');

    const invalidTier = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/31/summary`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(400);
    expect(invalidTier.body.errorCode).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for unknown journey and 403 FORBIDDEN for non-participant', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/1/summary`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(404);

    seedJourneyAndTier({ tier1Status: TierStatus.COMPLETED });

    const forbidden = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/1/summary`)
      .set('Authorization', authHeader(STRANGER_ID))
      .expect(403);
    expect(forbidden.body.errorCode).toBe('FORBIDDEN');
  });

  it('blocks GET /summary with 403 TIER_NOT_REVEALED when tier is IN_PROGRESS or LOCKED (R1)', async () => {
    seedJourneyAndTier({ tier1Status: TierStatus.IN_PROGRESS, tier2Status: TierStatus.LOCKED });

    const inProgressResp = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/1/summary`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(403);
    expect(inProgressResp.body.errorCode).toBe('TIER_NOT_REVEALED');

    const lockedResp = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/2/summary`)
      .set('Authorization', authHeader(DAVID_ID))
      .expect(403);
    expect(lockedResp.body.errorCode).toBe('TIER_NOT_REVEALED');
  });

  it('processes summary.generate job via BullMQ worker, transitions TierSummary to READY with convergencePercentage, emits SummaryReadyEvent, and exposes GET /summary', async () => {
    seedJourneyAndTier({
      tier1Status: TierStatus.COMPLETED,
      tier2Status: TierStatus.IN_PROGRESS,
      withPendingSummary: true,
    });

    const pendingResp = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/1/summary`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(pendingResp.body).toEqual({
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

    mockAiSummaryPort.generateSummary.mockResolvedValueOnce({
      headline: 'Beaucoup en commun',
      summaryText: 'Vous valorisez tous deux le dialogue et la considération.',
      sharedPoints: ['Attachement au dialogue', 'Cohérence sur 4 questions sur 5'],
      topicsToExplore: ['Communication', 'Valeurs personnelles'],
      suggestedIcebreakers: ['Quelle place donnez-vous aux temps calmes à deux ?'],
      convergencePercentage: 80,
    });

    await processor.process({
      id: 'summary-job-1',
      name: JOB_NAMES.GENERATE_TIER_SUMMARY,
      data: {
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_1_ID,
        summaryId: SUMMARY_1_ID,
        correlationId: 'req-summary-1',
      },
    } as unknown as Job<SummaryGenerateJobData>);

    expect(mockAiSummaryPort.generateSummary).toHaveBeenCalledTimes(1);
    const minimizedArg = mockAiSummaryPort.generateSummary.mock.calls[0][0];
    const serializedMinimized = JSON.stringify(minimizedArg);
    expect(serializedMinimized).not.toContain(SARAH_ID);
    expect(serializedMinimized).not.toContain(DAVID_ID);
    expect(serializedMinimized).not.toContain(JOURNEY_ID);
    expect(serializedMinimized).toContain('Participant A');
    expect(serializedMinimized).toContain('Participant B');

    expect(summaryReadyEvents).toHaveLength(1);
    expect(summaryReadyEvents[0].eventName).toBe(SUMMARY_READY_EVENT);
    expect(summaryReadyEvents[0].correlationId).toBe('req-summary-1');
    expect(summaryReadyEvents[0].payload).toEqual({
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      summaryStatus: 'READY',
      readyAt: fixedNow,
    });
    expect(JSON.stringify(summaryReadyEvents[0])).not.toContain('Réponse personnelle');

    const readyResp = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/1/summary`)
      .set('Authorization', authHeader(DAVID_ID))
      .expect(200);

    expect(readyResp.body).toEqual({
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      status: 'READY',
      source: 'AI_EXTERNAL',
      headline: 'Beaucoup en commun',
      summaryText: 'Vous valorisez tous deux le dialogue et la considération.',
      sharedPoints: ['Attachement au dialogue', 'Cohérence sur 4 questions sur 5'],
      topicsToExplore: ['Communication', 'Valeurs personnelles'],
      suggestedIcebreakers: ['Quelle place donnez-vous aux temps calmes à deux ?'],
      convergencePercentage: 80,
      generatedAt: '2026-11-28T15:00:00.000Z',
    });
  });

  it('falls back to HeuristicSummaryAdapter when external AI emits a forbidden moral term (R5)', async () => {
    seedJourneyAndTier({
      tier1Status: TierStatus.COMPLETED,
      withPendingSummary: true,
    });

    mockAiSummaryPort.generateSummary.mockResolvedValueOnce({
      headline: 'Duo incompatible',
      summaryText: 'Votre note de conformité révèle un mauvais choix.',
      sharedPoints: [],
      topicsToExplore: ['Valeurs'],
      suggestedIcebreakers: ['Pourquoi ?'],
      convergencePercentage: 15,
    });

    await processor.process({
      id: 'summary-job-r5',
      name: JOB_NAMES.GENERATE_TIER_SUMMARY,
      data: {
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_1_ID,
        summaryId: SUMMARY_1_ID,
      },
    } as unknown as Job<SummaryGenerateJobData>);

    const readyResp = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/1/summary`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(readyResp.body.status).toBe('READY');
    expect(readyResp.body.source).toBe('HEURISTIC_FALLBACK');
    expect(readyResp.body.convergencePercentage).toEqual(expect.any(Number));
    expect(readyResp.body.headline).not.toContain('incompatible');
  });

  it('bypasses external AI and uses HeuristicSummaryAdapter when a participant lacks AI_SUMMARY_PROCESSING consent', async () => {
    seedJourneyAndTier({
      tier1Status: TierStatus.COMPLETED,
      withPendingSummary: true,
      consentB: false,
    });

    await processor.process({
      id: 'summary-job-consent',
      name: JOB_NAMES.GENERATE_TIER_SUMMARY,
      data: {
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        tierProgressId: TIER_1_ID,
        summaryId: SUMMARY_1_ID,
      },
    } as unknown as Job<SummaryGenerateJobData>);

    expect(mockAiSummaryPort.generateSummary).not.toHaveBeenCalled();

    const readyResp = await request(app.getHttpServer())
      .get(`/api/v1/journeys/${JOURNEY_ID}/tiers/1/summary`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(readyResp.body.status).toBe('READY');
    expect(readyResp.body.source).toBe('HEURISTIC_FALLBACK');
    expect(readyResp.body.convergencePercentage).toBeGreaterThanOrEqual(0);
    expect(readyResp.body.convergencePercentage).toBeLessThanOrEqual(100);
  });
});
