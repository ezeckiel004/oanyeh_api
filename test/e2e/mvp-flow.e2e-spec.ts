import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Test, TestingModule } from '@nestjs/testing';
import { AccountRole, AccountStatus, Gender } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import {
  IOtpEmailSenderPort,
  SendOtpEmailInput,
} from '../../src/modules/auth/domain/ports/otp-email-sender.port';
import { OTP_EMAIL_SENDER_PORT } from '../../src/modules/auth/infrastructure/auth.tokens';
import { GenerateTierSummaryUseCase } from '../../src/modules/summary/application/use-cases/generate-tier-summary.use-case';
import { NonJudgmentalSummaryGuard } from '../../src/modules/summary/domain/policies/non-judgmental-summary.guard';
import { GenerateTierSummaryJobPayload } from '../../src/modules/answers/domain/ports/summary-job-producer.port';
import {
  PushNotificationPayload,
} from '../../src/modules/notifications/domain/entities/notification-types';
import { IPushSenderPort } from '../../src/modules/notifications/domain/ports/push-sender.port';
import { PUSH_SENDER_PORT } from '../../src/modules/notifications/infrastructure/notifications.tokens';
import { CLOCK_PORT, IClock } from '../../src/shared/domain/ports/clock.port';
import { LlmJsonClient } from '../../src/shared/infrastructure/ai/llm-json.client';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { JOB_NAMES, QUEUE_NAMES } from '../../src/shared/infrastructure/queues/queue-names';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { TestSocketIoClient } from '../chat/test-socket-client';
import { InMemoryE2ePrismaMock } from './in-memory-e2e-prisma';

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

describe('OANYEH MVP Cross-Module End-to-End Flow (B1..B9)', () => {
  jest.setTimeout(30000);

  let moduleRef: TestingModule;
  let app: INestApplication;
  let baseUrl: string;
  let generateTierSummaryUseCase: GenerateTierSummaryUseCase;

  const prismaMock = new InMemoryE2ePrismaMock();
  const sentEmails: SendOtpEmailInput[] = [];
  const sentPushes: Array<{ tokens: string[]; payload: PushNotificationPayload }> = [];
  const openSockets: TestSocketIoClient[] = [];

  const pushSenderMock: IPushSenderPort = {
    isConfigured: () => true,
    sendToTokens: jest.fn(async (tokens: string[], payload: PushNotificationPayload) => {
      sentPushes.push({ tokens: [...tokens], payload });
      return { sentCount: tokens.length, invalidTokens: [] };
    }),
  };

  let clockTimeMs = Date.UTC(2026, 10, 28, 12, 0, 0);
  const testClock: IClock = {
    now: () => {
      clockTimeMs += 1000;
      return new Date(clockTimeMs);
    },
    todayUtcDateString: () => '2026-11-28',
  };

  const otpEmailSenderMock: IOtpEmailSenderPort = {
    sendOtpEmail: jest.fn(async (input: SendOtpEmailInput) => {
      sentEmails.push(input);
    }),
  };

  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    getClient: jest.fn().mockReturnValue(null),
    onModuleDestroy: jest.fn(),
  };

  const enqueuedSummaryJobs: Array<{
    name: string;
    payload: GenerateTierSummaryJobPayload;
  }> = [];

  const summaryQueueMock = {
    add: jest.fn(async (name: string, payload: GenerateTierSummaryJobPayload) => {
      enqueuedSummaryJobs.push({ name, payload });
      return { id: `e2e-job-${enqueuedSummaryJobs.length}` };
    }),
    close: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue(redisMock)
      .overrideProvider(getQueueToken(QUEUE_NAMES.SUMMARY_GENERATION))
      .useValue(summaryQueueMock)
      .overrideProvider(OTP_EMAIL_SENDER_PORT)
      .useValue(otpEmailSenderMock)
      .overrideProvider(CLOCK_PORT)
      .useValue(testClock)
      .overrideProvider(LlmJsonClient)
      .useValue({
        provider: 'heuristic',
        isConfigured: false,
        generateJson: jest.fn(),
        generateText: jest.fn(),
      })
      .overrideProvider(PUSH_SENDER_PORT)
      .useValue(pushSenderMock)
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
    app.useWebSocketAdapter(new IoAdapter(app));
    await app.listen(0);

    const address = app.getHttpServer().address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    baseUrl = `http://127.0.0.1:${port}`;
    generateTierSummaryUseCase = moduleRef.get(GenerateTierSummaryUseCase);
  });

  afterAll(async () => {
    while (openSockets.length > 0) {
      openSockets.pop()!.close();
    }
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    prismaMock.seedPublishedQuestions([1, 2, 3, 4, 5], 10);
    sentEmails.length = 0;
    enqueuedSummaryJobs.length = 0;
    jest.clearAllMocks();
  });

  async function registerVerifyAndLogin(params: {
    email: string;
    phoneE164: string;
    password: string;
    birthDate: string;
  }): Promise<{ userId: string; accessToken: string }> {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: params.email,
        phoneE164: params.phoneE164,
        password: params.password,
        birthDate: params.birthDate,
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      })
      .expect(201);

    const userId = regRes.body.userId as string;
    const dispatched = [...sentEmails].reverse().find((m) => m.toEmail === params.email);
    expect(dispatched).toBeDefined();

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-contact')
      .send({
        email: params.email,
        channel: 'EMAIL',
        code: dispatched!.code,
      })
      .expect(200);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: params.email,
        password: params.password,
      })
      .expect(200);

    const accessToken = loginRes.body.accessToken as string;
    expect(typeof accessToken).toBe('string');

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.id).toBe(userId);
        expect(res.body.status).toBe('ACTIVE');
      });

    return { userId, accessToken };
  }

  it('runs the full MVP duo journey across B1..B8 while enforcing R1, R2, R3, R4, R5, D1..D7', async () => {
    const server = app.getHttpServer();

    // =========================================================================
    // 1. B1 — AUTH: underage rejection (R4), registration, Email OTP (D4), login
    // =========================================================================
    const currentYear = testClock.now().getUTCFullYear();
    const underageBirthDate = `${currentYear - 17}-01-15`;

    const minorRes = await request(server)
      .post('/api/v1/auth/register')
      .send({
        email: 'carol.mineure@exemple.fr',
        password: 'MotDePasseTresSur2026!',
        birthDate: underageBirthDate,
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      })
      .expect(403);
    expect(minorRes.body.errorCode).toBe('UNDERAGE_NOT_ALLOWED');

    const alice = await registerVerifyAndLogin({
      email: 'alice@exemple.fr',
      phoneE164: '+33611111111',
      password: 'MotDePasseAlice2026!',
      birthDate: '1996-05-14',
    });

    const bob = await registerVerifyAndLogin({
      email: 'bob@exemple.fr',
      phoneE164: '+33622222222',
      password: 'MotDePasseBob2026!',
      birthDate: '1995-03-22',
    });

    // =========================================================================
    // 2. B2 — PROFILES & CONSENTS: R3 faith consent gate, country FR (D7)
    // =========================================================================
    // R3 & R4: WITH_FAITH without SENSITIVE_DATA_FAITH_AND_VALUES consent is rejected (403)
    await request(server)
      .put('/api/v1/profile/me')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({
        displayName: 'Alice',
        bio: 'Curieuse et bienveillante',
        city: 'Paris',
        countryCode: 'FR',
        gender: 'WOMAN',
        seekingGenders: ['MAN'],
        relationshipMode: 'BOTH',
        faithPreference: 'WITH_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY', 'KINDNESS'],
        ageRangeMin: 24,
        ageRangeMax: 38,
        isDiscoverable: true,
      })
      .expect(403);

    // Grant explicit faith consent + AI summary consent for Alice
    await request(server)
      .post('/api/v1/profile/consents')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        granted: true,
      })
      .expect(200);

    await request(server)
      .post('/api/v1/profile/consents')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({
        consentType: 'AI_SUMMARY_PROCESSING',
        policyVersion: '2026-11',
        granted: true,
      })
      .expect(200);

    await request(server)
      .post('/api/v1/profile/consents')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({
        consentType: 'AI_SUMMARY_PROCESSING',
        policyVersion: '2026-11',
        granted: true,
      })
      .expect(200);

    // Upsert Alice (WITH_FAITH, FR) and Bob (WITHOUT_FAITH, FR)
    await request(server)
      .put('/api/v1/profile/me')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({
        displayName: 'Alice',
        bio: 'Curieuse et bienveillante',
        city: 'Paris',
        countryCode: 'FR',
        latitude: 48.8566,
        longitude: 2.3522,
        gender: 'WOMAN',
        seekingGenders: ['MAN'],
        relationshipMode: 'BOTH',
        faithPreference: 'WITH_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY', 'KINDNESS'],
        ageRangeMin: 24,
        ageRangeMax: 38,
        isDiscoverable: true,
      })
      .expect(200)
      .expect((res) => {
        expect(res.body.countryCode).toBe('FR');
        expect(res.body.faithPreference).toBe('WITH_FAITH');
        expect(res.body.isDiscoverable).toBe(true);
      });

    await request(server)
      .put('/api/v1/profile/me')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({
        displayName: 'Bob',
        bio: 'Calme et attentif',
        city: 'Lyon',
        countryCode: 'FR',
        latitude: 45.764,
        longitude: 4.8357,
        gender: 'MAN',
        seekingGenders: ['WOMAN'],
        relationshipMode: 'DATING',
        faithPreference: 'WITHOUT_FAITH',
        intentions: ['SERIOUS_RELATIONSHIP'],
        values: ['HONESTY', 'EMPATHY'],
        ageRangeMin: 24,
        ageRangeMax: 38,
        isDiscoverable: true,
      })
      .expect(200)
      .expect((res) => {
        expect(res.body.countryCode).toBe('FR');
        expect(res.body.faithPreference).toBe('WITHOUT_FAITH');
        expect(res.body.isDiscoverable).toBe(true);
      });

    // Seed an extra discoverable user in Germany (DE) to verify D7 default COUNTRY filter
    const foreignUserId = '99999999-9999-4999-8999-999999999999';
    const now = testClock.now();
    prismaMock.users.set(foreignUserId, {
      id: foreignUserId,
      email: 'hans@exemple.de',
      phoneE164: null,
      passwordHash: 'hash',
      birthDate: new Date('1994-07-10T00:00:00.000Z'),
      role: AccountRole.USER,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: now,
      phoneVerifiedAt: null,
      suspendedUntil: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    prismaMock.profiles.set(foreignUserId, {
      userId: foreignUserId,
      displayName: 'Hans',
      bio: 'Berlin',
      city: 'Berlin',
      countryCode: 'DE',
      latitude: 52.52,
      longitude: 13.405,
      searchRadiusKm: null,
      avatarUrl: null,
      gender: Gender.MAN,
      seekingGenders: [Gender.WOMAN],
      relationshipMode: 'DATING',
      faithPreference: 'WITHOUT_FAITH',
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY'],
      ageRangeMin: 22,
      ageRangeMax: 45,
      isDiscoverable: true,
      createdAt: now,
      updatedAt: now,
    });

    // Register FCM tokens for Alice & Bob (B10)
    await request(server)
      .post('/api/v1/notifications/device-tokens')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({
        token: 'fcm-alice-e2e-token-1234567890',
        platform: 'ANDROID',
      })
      .expect(201);
    await request(server)
      .post('/api/v1/notifications/device-tokens')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({
        token: 'fcm-bob-e2e-token-1234567890',
        platform: 'ANDROID',
      })
      .expect(201);

    // =========================================================================
    // 3. B3 + B4 — Daily suggestions (D7) & Mutual match -> atomic Match, Conversation (D5), DuoJourney (D1/D2, R3)
    // =========================================================================
    const aliceSuggestions = await request(server)
      .get('/api/v1/matching/suggestions')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(aliceSuggestions.body.items).toHaveLength(1);
    expect(aliceSuggestions.body.items[0].profile.userId).toBe(bob.userId);

    const bobSuggestions = await request(server)
      .get('/api/v1/matching/suggestions')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(bobSuggestions.body.items).toHaveLength(1);
    expect(bobSuggestions.body.items[0].profile.userId).toBe(alice.userId);

    const decisionA = await request(server)
      .post('/api/v1/matching/decisions')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({
        targetUserId: bob.userId,
        decision: 'INTERESTED',
        mode: 'DATING',
      })
      .expect(201);
    expect(decisionA.body.isMutualMatch).toBe(false);
    expect(decisionA.body.matchId).toBeNull();

    const decisionB = await request(server)
      .post('/api/v1/matching/decisions')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({
        targetUserId: alice.userId,
        decision: 'INTERESTED',
        mode: 'DATING',
      })
      .expect(201);
    expect(decisionB.body.isMutualMatch).toBe(true);
    expect(typeof decisionB.body.matchId).toBe('string');
    expect(typeof decisionB.body.journeyId).toBe('string');
    expect(typeof decisionB.body.conversationId).toBe('string');

    const journeyId = decisionB.body.journeyId as string;
    const conversationId = decisionB.body.conversationId as string;

    // Verify DuoJourney initialized with 30 tiers and WITHOUT_FAITH (R3 mixed duo)
    const journeyDetail = await request(server)
      .get(`/api/v1/journeys/${journeyId}`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(journeyDetail.body.faithMode).toBe('WITHOUT_FAITH');
    expect(journeyDetail.body.totalTiers).toBe(30);
    expect(journeyDetail.body.currentTierNumber).toBe(1);
    expect(journeyDetail.body.tiers).toHaveLength(30);
    expect(journeyDetail.body.tiers[0].status).toBe('IN_PROGRESS');
    expect(journeyDetail.body.tiers[0].questionsCount).toBe(5);
    expect(journeyDetail.body.tiers[1].status).toBe('LOCKED');

    // Verify Conversation open immediately at match (D5)
    const aliceConvs = await request(server)
      .get('/api/v1/conversations')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(aliceConvs.body.items).toHaveLength(1);
    expect(aliceConvs.body.items[0].conversationId).toBe(conversationId);
    expect(aliceConvs.body.items[0].isReadOnly).toBe(false);

    // =========================================================================
    // 4. B7 — CHAT: open from match + WebSocket realtime events
    // =========================================================================
    const aliceSocket = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: alice.accessToken },
    });
    const bobSocket = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: bob.accessToken },
    });
    openSockets.push(aliceSocket, bobSocket);

    await Promise.all([
      aliceSocket.waitForEvent('system.connected'),
      bobSocket.waitForEvent('system.connected'),
    ]);

    expect(
      await aliceSocket.emitWithAck('chat.join_conversation', { conversationId }),
    ).toMatchObject({ ok: true });
    expect(await bobSocket.emitWithAck('chat.join_conversation', { conversationId })).toMatchObject(
      { ok: true },
    );
    expect(await aliceSocket.emitWithAck('journey.subscribe', { journeyId })).toMatchObject({
      ok: true,
    });
    expect(await bobSocket.emitWithAck('journey.subscribe', { journeyId })).toMatchObject({
      ok: true,
    });

    const aliceMessageBody = 'Bonjour Bob, ravie de commencer ce parcours avec toi !';
    const msgARes = await request(server)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ body: aliceMessageBody })
      .expect(201);
    const aliceMessageId = msgARes.body.messageId as string;

    await bobSocket.waitForEvent('chat.message_created');

    const bobMessagesRes = await request(server)
      .get(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(bobMessagesRes.body.items).toHaveLength(2);
    expect(bobMessagesRes.body.items[0].body).toBe(aliceMessageBody);
    expect(bobMessagesRes.body.items[1].senderType).toBe('AI_COMPANION');

    await request(server)
      .post(`/api/v1/conversations/${conversationId}/read`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({ lastReadMessageId: aliceMessageId })
      .expect(204);

    const bobMessageBody = 'Bonjour Alice, très heureux de partager ces questions !';
    const bobReplyRes = await request(server)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({ body: bobMessageBody, replyToMessageId: aliceMessageId })
      .expect(201);
    expect(bobReplyRes.body.replyToMessageId).toBe(aliceMessageId);
    expect(bobReplyRes.body.replyTo?.messageId).toBe(aliceMessageId);
    expect(bobReplyRes.body.replyTo?.body).toBe(aliceMessageBody);

    // B10: Match & WhatsApp-style Chat FCM pushes dispatched with sender name & message preview
    await new Promise((resolve) => setImmediate(resolve));
    expect(
      sentPushes.some((p) => p.payload.data.type === 'MATCH_CREATED'),
    ).toBe(true);
    const chatPush = sentPushes.find(
      (p) =>
        p.payload.data.type === 'CHAT_MESSAGE' &&
        p.tokens.includes('fcm-bob-e2e-token-1234567890'),
    );
    expect(chatPush).toBeDefined();
    expect(chatPush!.payload.title).toBe('Alice');
    expect(chatPush!.payload.body).toBe(aliceMessageBody);
    expect(chatPush!.payload.tag).toBe(`chat:${conversationId}`);
    expect(chatPush!.payload.data.route).toBe(`/conversations/${conversationId}`);

    // =========================================================================
    // 5. B4 + B5 — PARCOURS & RÉVÉLATION DIFFÉRÉE (R1 & R2)
    // =========================================================================
    // R2: Tier 2 is LOCKED -> 403 TIER_LOCKED
    const lockedTierRes = await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/2`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(403);
    expect(lockedTierRes.body.errorCode).toBe('TIER_LOCKED');

    // Tier 1 has 5 questions in WITHOUT_FAITH variant and NEVER exposes partnerAnswer (R1)
    const tier1AliceInitial = await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/1`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(tier1AliceInitial.body.questions).toHaveLength(5);
    expect(collectObjectKeys(tier1AliceInitial.body).has('partnerAnswer')).toBe(false);

    interface TierQuestionItem {
      journeyQuestionId: string;
      questionType: 'SINGLE_CHOICE' | 'CHOICE_WITH_NOTE' | 'OPEN_TEXT';
      promptText: string;
    }
    const questions = tier1AliceInitial.body.questions as TierQuestionItem[];
    expect(questions[0].promptText).toContain('[SANS_FOI]');

    const aliceAnswerPayloads = questions.map((q, idx) => {
      if (q.questionType === 'OPEN_TEXT') {
        return { textResponse: `Secret d'Alice question ${idx + 1}` };
      }
      if (q.questionType === 'SINGLE_CHOICE') {
        return { selectedOptionKey: 'OPTION_1' };
      }
      return {
        selectedOptionKey: 'OPTION_1',
        textResponse: `Note d'Alice question ${idx + 1}`,
      };
    });

    const bobAnswerPayloads = questions.map((q, idx) => {
      if (q.questionType === 'OPEN_TEXT') {
        return { textResponse: `Secret de Bob question ${idx + 1}` };
      }
      if (q.questionType === 'SINGLE_CHOICE') {
        return { selectedOptionKey: 'OPTION_1' };
      }
      return {
        selectedOptionKey: idx % 2 === 0 ? 'OPTION_1' : 'OPTION_2',
        textResponse: `Note de Bob question ${idx + 1}`,
      };
    });

    // Alice answers all 5 questions of Tier 1 while Bob has answered 0
    for (let i = 0; i < questions.length; i += 1) {
      const submitRes = await request(server)
        .post(
          `/api/v1/journeys/${journeyId}/tiers/1/questions/${questions[i].journeyQuestionId}/answer`,
        )
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send(aliceAnswerPayloads[i])
        .expect(201);

      expect(submitRes.body.justRevealed).toBe(false);
      expect(submitRes.body.nextTierUnlocked).toBe(false);
      expect(submitRes.body.myAnsweredCount).toBe(i + 1);
      expect(collectObjectKeys(submitRes.body).has('partnerAnswer')).toBe(false);
    }

    await bobSocket.waitForEvent('journey.partner_answered');
    // R1: WS frames received by Bob must NEVER contain Alice's answer text or selectedOptionKey
    const bobWsFramesConcat = bobSocket.rawFrames.join('\n');
    expect(bobWsFramesConcat).not.toContain("Secret d'Alice");
    expect(bobWsFramesConcat).not.toContain("Note d'Alice");
    expect(bobWsFramesConcat).not.toContain('selectedOptionKey');

    // Bob has answered 0/5 -> revelation & summary return 403 TIER_NOT_REVEALED for A & B
    for (const token of [alice.accessToken, bob.accessToken]) {
      const rev0 = await request(server)
        .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      expect(rev0.body.errorCode).toBe('TIER_NOT_REVEALED');

      const sum0 = await request(server)
        .get(`/api/v1/journeys/${journeyId}/tiers/1/summary`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      expect(sum0.body.errorCode).toBe('TIER_NOT_REVEALED');
    }

    // R1: GET /tiers/1 never exposes partnerAnswer (even when Alice answered 5/5 and Bob 0/5)
    const tier1BobView0 = await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/1`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(collectObjectKeys(tier1BobView0.body).has('partnerAnswer')).toBe(false);
    expect(JSON.stringify(tier1BobView0.body)).not.toContain("Secret d'Alice");
    expect(JSON.stringify(tier1BobView0.body)).not.toContain("Note d'Alice");
    expect(
      (tier1BobView0.body.questions as Array<{ partnerHasAnswered: boolean }>).every(
        (q) => q.partnerHasAnswered === true,
      ),
    ).toBe(true);

    // Bob answers 4/5 questions -> still 403 TIER_NOT_REVEALED for both A & B, tier 2 still LOCKED
    for (let i = 0; i < 4; i += 1) {
      const res4 = await request(server)
        .post(
          `/api/v1/journeys/${journeyId}/tiers/1/questions/${questions[i].journeyQuestionId}/answer`,
        )
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send(bobAnswerPayloads[i])
        .expect(201);
      expect(res4.body.justRevealed).toBe(false);
    }

    for (const token of [alice.accessToken, bob.accessToken]) {
      const rev4 = await request(server)
        .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      expect(rev4.body.errorCode).toBe('TIER_NOT_REVEALED');

      const sum4 = await request(server)
        .get(`/api/v1/journeys/${journeyId}/tiers/1/summary`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      expect(sum4.body.errorCode).toBe('TIER_NOT_REVEALED');
    }

    const tier1AliceViewAt4 = await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/1`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(collectObjectKeys(tier1AliceViewAt4.body).has('partnerAnswer')).toBe(false);
    expect(JSON.stringify(tier1AliceViewAt4.body)).not.toContain('Note de Bob');

    await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/2`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(403)
      .expect((res) => {
        expect(res.body.errorCode).toBe('TIER_LOCKED');
      });

    // Bob answers the 5th question -> justRevealed: true, tier 2 unlocked IN_PROGRESS
    const res5 = await request(server)
      .post(
        `/api/v1/journeys/${journeyId}/tiers/1/questions/${questions[4].journeyQuestionId}/answer`,
      )
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send(bobAnswerPayloads[4])
      .expect(201);

    expect(res5.body.justRevealed).toBe(true);
    expect(res5.body.tierStatus).toBe('COMPLETED');
    expect(res5.body.nextTierUnlocked).toBe(true);
    expect(res5.body.unlockedTierNumber).toBe(2);
    expect(enqueuedSummaryJobs).toHaveLength(1);
    expect(enqueuedSummaryJobs[0].name).toBe(JOB_NAMES.GENERATE_TIER_SUMMARY);
    expect(typeof enqueuedSummaryJobs[0].payload.summaryId).toBe('string');

    // WS journey.tier_revealed delivered to both without answer payloads (R1)
    await Promise.all([
      aliceSocket.waitForEvent('journey.tier_revealed'),
      bobSocket.waitForEvent('journey.tier_revealed'),
    ]);

    // GET /revelation = 200 with all 5 pairs of answers A & B
    const aliceRevelation = await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(aliceRevelation.body.items).toHaveLength(5);
    expect(aliceRevelation.body.items[4].myAnswer.textResponse).toBe("Note d'Alice question 5");
    expect(aliceRevelation.body.items[4].partnerAnswer.textResponse).toBe(
      'Note de Bob question 5',
    );

    const bobRevelation = await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/1/revelation`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(bobRevelation.body.items).toHaveLength(5);
    expect(bobRevelation.body.items[4].myAnswer.textResponse).toBe('Note de Bob question 5');
    expect(bobRevelation.body.items[4].partnerAnswer.textResponse).toBe(
      "Note d'Alice question 5",
    );

    // R2: Tier 2 is now IN_PROGRESS and accessible, Tier 3 remains LOCKED
    const journeyAfterTier1 = await request(server)
      .get(`/api/v1/journeys/${journeyId}`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(journeyAfterTier1.body.currentTierNumber).toBe(2);
    expect(journeyAfterTier1.body.tiers[0].status).toBe('COMPLETED');
    expect(journeyAfterTier1.body.tiers[1].status).toBe('IN_PROGRESS');

    await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/2`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);

    await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/3`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(403)
      .expect((res) => {
        expect(res.body.errorCode).toBe('TIER_LOCKED');
      });

    // =========================================================================
    // 6. B6 — SUMMARY (R5 & D3): execute GenerateTierSummaryUseCase -> GET /summary READY
    // =========================================================================
    const pendingSummaryRes = await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/1/summary`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(pendingSummaryRes.body.status).toBe('PENDING');

    const jobPayload = enqueuedSummaryJobs[0].payload;
    const summaryExecResult = await generateTierSummaryUseCase.execute({
      journeyId: jobPayload.journeyId,
      tierNumber: jobPayload.tierNumber,
      tierProgressId: jobPayload.tierProgressId,
      summaryId: jobPayload.summaryId,
    });
    expect(summaryExecResult.summary?.status).toBe('READY');
    await Promise.all([
      aliceSocket.waitForEvent('journey.summary_ready'),
      bobSocket.waitForEvent('journey.summary_ready'),
    ]);

    const readySummaryRes = await request(server)
      .get(`/api/v1/journeys/${journeyId}/tiers/1/summary`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);

    expect(readySummaryRes.body.status).toBe('READY');
    expect(typeof readySummaryRes.body.convergencePercentage).toBe('number');
    expect(readySummaryRes.body.convergencePercentage).toBeGreaterThanOrEqual(0);
    expect(readySummaryRes.body.convergencePercentage).toBeLessThanOrEqual(100);
    expect(Array.isArray(readySummaryRes.body.suggestedIcebreakers)).toBe(true);
    expect(readySummaryRes.body.suggestedIcebreakers.length).toBeGreaterThanOrEqual(1);

    const guardCheck = NonJudgmentalSummaryGuard.inspect({
      headline: readySummaryRes.body.headline as string,
      summaryText: readySummaryRes.body.summaryText as string,
      sharedPoints: readySummaryRes.body.sharedPoints as string[],
      topicsToExplore: readySummaryRes.body.topicsToExplore as string[],
      suggestedIcebreakers: readySummaryRes.body.suggestedIcebreakers as string[],
      convergencePercentage: readySummaryRes.body.convergencePercentage as number,
    });
    expect(guardCheck.isSafe).toBe(true);

    // =========================================================================
    // 7. B8 — RGPD EXPORT (R1 & R4): caller data only, never partner answers/messages
    // =========================================================================
    const aliceExport = await request(server)
      .get('/api/v1/safety/account/export')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .expect(200);

    expect(aliceExport.body.account.id).toBe(alice.userId);
    expect(aliceExport.body.account.email).toBe('alice@exemple.fr');
    expect(aliceExport.body.profile.displayName).toBe('Alice');
    expect(aliceExport.body.ownAnswers).toHaveLength(5);
    expect(aliceExport.body.ownMessages).toHaveLength(1);
    expect(aliceExport.body.ownMessages[0].body).toBe(aliceMessageBody);

    const aliceExportJson = JSON.stringify(aliceExport.body);
    expect(aliceExportJson).not.toContain('Secret de Bob');
    expect(aliceExportJson).not.toContain('Note de Bob');
    expect(aliceExportJson).not.toContain(bobMessageBody);
    expect(aliceExportJson).not.toContain('bob@exemple.fr');

    const bobExport = await request(server)
      .get('/api/v1/safety/account/export')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .expect(200);

    expect(bobExport.body.account.id).toBe(bob.userId);
    expect(bobExport.body.ownAnswers).toHaveLength(5);
    expect(bobExport.body.ownMessages).toHaveLength(1);
    expect(bobExport.body.ownMessages[0].body).toBe(bobMessageBody);

    const bobExportJson = JSON.stringify(bobExport.body);
    expect(bobExportJson).not.toContain("Secret d'Alice");
    expect(bobExportJson).not.toContain("Note d'Alice");
    expect(bobExportJson).not.toContain(aliceMessageBody);
    expect(bobExportJson).not.toContain('alice@exemple.fr');
  });
});
