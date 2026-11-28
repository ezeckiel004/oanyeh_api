import { INestApplication, ValidationPipe } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import {
  IOtpEmailSenderPort,
  SendOtpEmailInput,
} from '../../src/modules/auth/domain/ports/otp-email-sender.port';
import { OTP_EMAIL_SENDER_PORT } from '../../src/modules/auth/infrastructure/auth.tokens';
import {
  ACCOUNT_BLOCKED_EVENT,
  ACCOUNT_DELETED_EVENT,
  AccountBlockedEvent,
  AccountDeletedEvent,
} from '../../src/shared/events/account.events';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { InMemorySafetyPrismaMock } from './in-memory-safety-prisma';

describe('Safety Module HTTP Integration (/api/v1/safety/*)', () => {
  let app: INestApplication;
  let eventEmitter: EventEmitter2;
  const prismaMock = new InMemorySafetyPrismaMock();
  const sentEmails: SendOtpEmailInput[] = [];
  const blockedEvents: AccountBlockedEvent[] = [];
  const deletedEvents: AccountDeletedEvent[] = [];

  const otpEmailSenderMock: IOtpEmailSenderPort = {
    sendOtpEmail: jest.fn(async (input: SendOtpEmailInput) => {
      sentEmails.push(input);
    }),
  };

  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    onModuleDestroy: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue(redisMock)
      .overrideProvider(OTP_EMAIL_SENDER_PORT)
      .useValue(otpEmailSenderMock)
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

    eventEmitter = moduleRef.get(EventEmitter2);
    eventEmitter.on(ACCOUNT_BLOCKED_EVENT, (event: AccountBlockedEvent) => {
      blockedEvents.push(event);
    });
    eventEmitter.on(ACCOUNT_DELETED_EVENT, (event: AccountDeletedEvent) => {
      deletedEvents.push(event);
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    sentEmails.length = 0;
    blockedEvents.length = 0;
    deletedEvents.length = 0;
    jest.clearAllMocks();
  });

  async function registerAndVerifyUser(
    email: string,
    password = 'MotDePasseTresSur2026!',
  ): Promise<{ userId: string; accessToken: string; refreshToken: string }> {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        phoneE164: email.startsWith('sarah') ? '+33612345678' : '+33698765432',
        password,
        birthDate: '1996-05-15',
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      })
      .expect(201);

    const otp = sentEmails[sentEmails.length - 1].code;
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-contact')
      .send({
        email,
        channel: 'EMAIL',
        code: otp,
      })
      .expect(200);

    return {
      userId: regRes.body.userId as string,
      accessToken: verifyRes.body.accessToken as string,
      refreshToken: verifyRes.body.refreshToken as string,
    };
  }

  function seedSharedDuoScenario(sarahId: string, davidId: string) {
    const [userLowId, userHighId] = sarahId < davidId ? [sarahId, davidId] : [davidId, sarahId];
    const matchId = '10000000-0000-4000-8000-000000000001';
    const journeyId = '20000000-0000-4000-8000-000000000001';
    const convId = '30000000-0000-4000-8000-000000000001';
    const tier1Id = '40000000-0000-4000-8000-000000000001';
    const tier2Id = '40000000-0000-4000-8000-000000000002';
    const q1Id = '50000000-0000-4000-8000-000000000001';
    const q2Id = '50000000-0000-4000-8000-000000000002';
    const jq1Id = '60000000-0000-4000-8000-000000000001';
    const jq2Id = '60000000-0000-4000-8000-000000000002';
    const sarahAns1Id = '70000000-0000-4000-8000-000000000001';
    const davidAns1Id = '70000000-0000-4000-8000-000000000002';
    const davidAns2InProgressId = '70000000-0000-4000-8000-000000000003';
    const sarahMsgId = '80000000-0000-4000-8000-000000000001';
    const davidMsgId = '80000000-0000-4000-8000-000000000002';
    const now = new Date('2026-11-28T10:00:00.000Z');

    prismaMock.profiles.set(sarahId, {
      userId: sarahId,
      displayName: 'Sarah',
      bio: 'Bio privée de Sarah',
      city: 'Lyon',
      countryCode: 'FR',
      latitude: 45.764,
      longitude: 4.8357,
      searchRadiusKm: 30,
      avatarUrl: 'https://cdn.oanyeh.local/sarah.jpg',
      gender: 'WOMAN',
      seekingGenders: ['MAN'],
      relationshipMode: 'DATING',
      faithPreference: 'WITHOUT_FAITH',
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY', 'KINDNESS'],
      ageRangeMin: 24,
      ageRangeMax: 36,
      isDiscoverable: true,
      createdAt: now,
      updatedAt: now,
    });

    prismaMock.dailySuggestions.push(
      {
        id: '90000000-0000-4000-8000-000000000001',
        userId: sarahId,
        suggestedUserId: davidId,
        suggestionDateUtc: new Date('2026-11-28T00:00:00.000Z'),
        rank: 1,
        reasonTags: ['VALUES'],
        createdAt: now,
      },
      {
        id: '90000000-0000-4000-8000-000000000002',
        userId: davidId,
        suggestedUserId: sarahId,
        suggestionDateUtc: new Date('2026-11-28T00:00:00.000Z'),
        rank: 1,
        reasonTags: ['VALUES'],
        createdAt: now,
      },
    );

    prismaMock.matches.set(matchId, {
      id: matchId,
      userLowId,
      userHighId,
      effectiveMode: 'DATING',
      status: 'ACTIVE',
      matchedAt: now,
      closedAt: null,
      closedById: null,
    });

    prismaMock.duoJourneys.set(journeyId, {
      id: journeyId,
      matchId,
      participantAId: sarahId,
      participantBId: davidId,
      mode: 'DATING',
      faithMode: 'WITHOUT_FAITH',
      status: 'ACTIVE',
      currentTierNumber: 2,
      totalTiers: 5,
      startedAt: now,
      completedAt: null,
      updatedAt: now,
    });

    prismaMock.tierProgresses.set(tier1Id, {
      id: tier1Id,
      journeyId,
      tierNumber: 1,
      status: 'COMPLETED',
      questionsCount: 5,
      unlockedAt: now,
      completedAt: now,
    });

    prismaMock.tierProgresses.set(tier2Id, {
      id: tier2Id,
      journeyId,
      tierNumber: 2,
      status: 'IN_PROGRESS',
      questionsCount: 5,
      unlockedAt: now,
      completedAt: null,
    });

    prismaMock.questions.set(q1Id, {
      id: q1Id,
      code: 'Q_TIER1_1',
      tierNumber: 1,
      category: 'VALUES',
      questionType: 'CHOICE_WITH_NOTE',
      status: 'PUBLISHED',
    });
    prismaMock.questions.set(q2Id, {
      id: q2Id,
      code: 'Q_TIER2_1',
      tierNumber: 2,
      category: 'FUTURE_PLANS',
      questionType: 'OPEN_TEXT',
      status: 'PUBLISHED',
    });

    prismaMock.questionVariants.push(
      {
        id: '51000000-0000-4000-8000-000000000001',
        questionId: q1Id,
        faithMode: 'WITHOUT_FAITH',
        promptText: 'Quelle valeur guide le plus vos décisions ?',
        helperText: null,
      },
      {
        id: '51000000-0000-4000-8000-000000000002',
        questionId: q2Id,
        faithMode: 'WITHOUT_FAITH',
        promptText: 'Comment imaginez-vous votre quotidien idéal ?',
        helperText: null,
      },
    );

    prismaMock.questionOptions.push({
      id: '52000000-0000-4000-8000-000000000001',
      variantId: '51000000-0000-4000-8000-000000000001',
      optionKey: 'HONESTY',
      label: 'L’honnêteté avant tout',
      orderIndex: 1,
    });

    prismaMock.journeyQuestions.set(jq1Id, {
      id: jq1Id,
      tierProgressId: tier1Id,
      questionId: q1Id,
      orderIndex: 1,
    });
    prismaMock.journeyQuestions.set(jq2Id, {
      id: jq2Id,
      tierProgressId: tier2Id,
      questionId: q2Id,
      orderIndex: 1,
    });

    prismaMock.journeyAnswers.set(sarahAns1Id, {
      id: sarahAns1Id,
      journeyId,
      tierProgressId: tier1Id,
      journeyQuestionId: jq1Id,
      authorUserId: sarahId,
      selectedOptionKey: 'HONESTY',
      textResponse: 'Réponse personnelle de Sarah palier 1',
      submittedAt: now,
    });
    prismaMock.journeyAnswers.set(davidAns1Id, {
      id: davidAns1Id,
      journeyId,
      tierProgressId: tier1Id,
      journeyQuestionId: jq1Id,
      authorUserId: davidId,
      selectedOptionKey: 'HONESTY',
      textResponse: 'SECRET_PARTNER_ANSWER_TIER1_DAVID',
      submittedAt: now,
    });
    prismaMock.journeyAnswers.set(davidAns2InProgressId, {
      id: davidAns2InProgressId,
      journeyId,
      tierProgressId: tier2Id,
      journeyQuestionId: jq2Id,
      authorUserId: davidId,
      selectedOptionKey: null,
      textResponse: 'SECRET_UNREVEALED_ANSWER_TIER2_DAVID',
      submittedAt: now,
    });

    prismaMock.conversations.set(convId, {
      id: convId,
      matchId,
      participantAId: sarahId,
      participantBId: davidId,
      isReadOnly: false,
      lastMessageAt: now,
      createdAt: now,
    });

    prismaMock.messages.set(sarahMsgId, {
      id: sarahMsgId,
      conversationId: convId,
      senderId: sarahId,
      body: 'Bonjour David, ravie de te rencontrer !',
      readAt: null,
      createdAt: now,
    });
    prismaMock.messages.set(davidMsgId, {
      id: davidMsgId,
      conversationId: convId,
      senderId: davidId,
      body: 'MESSAGE_PRIVE_DE_DAVID_NE_PAS_EXPORTER',
      readAt: null,
      createdAt: now,
    });

    return {
      matchId,
      journeyId,
      convId,
      davidAns1Id,
      davidAns2InProgressId,
      davidMsgId,
    };
  }

  it('rejects unauthenticated requests to all safety endpoints with 401', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/safety/reports')
      .send({
        reportedUserId: '22222222-2222-4222-8222-222222222222',
        contextType: 'PROFILE',
        reason: 'HARASSMENT',
      })
      .expect(401);

    await request(app.getHttpServer()).get('/api/v1/safety/account/export').expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/safety/account/delete')
      .send({ currentPassword: 'x', confirmationText: 'SUPPRIMER' })
      .expect(401);
  });

  it('enforces R1 on JOURNEY_ANSWER report (403 while IN_PROGRESS), allows COMPLETED report, and closes relations on alsoBlock', async () => {
    const sarah = await registerAndVerifyUser('sarah@exemple.fr');
    const david = await registerAndVerifyUser('david@exemple.fr');
    const seeded = seedSharedDuoScenario(sarah.userId, david.userId);

    // 1. Report on unrevealed tier (IN_PROGRESS) -> 403 TIER_NOT_REVEALED (R1)
    const unrevealedRes = await request(app.getHttpServer())
      .post('/api/v1/safety/reports')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .send({
        reportedUserId: david.userId,
        contextType: 'JOURNEY_ANSWER',
        contextId: seeded.davidAns2InProgressId,
        reason: 'INAPPROPRIATE_CONTENT',
        alsoBlock: true,
      })
      .expect(403);

    expect(unrevealedRes.body.errorCode).toBe('TIER_NOT_REVEALED');
    expect(prismaMock.reports.size).toBe(0);
    expect(prismaMock.userBlocks).toHaveLength(0);
    expect(blockedEvents).toHaveLength(0);

    // 2. Report on CHAT_MESSAGE with alsoBlock: false -> 201 without blocking
    const chatReportRes = await request(app.getHttpServer())
      .post('/api/v1/safety/reports')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .send({
        reportedUserId: david.userId,
        contextType: 'CHAT_MESSAGE',
        contextId: seeded.davidMsgId,
        reason: 'SPAM_SCAM',
        details: 'Lien suspect',
        alsoBlock: false,
      })
      .expect(201);

    expect(chatReportRes.body).toEqual({
      reportId: expect.any(String),
      status: 'OPEN',
      blocked: false,
      createdAt: expect.any(String),
    });
    expect(prismaMock.userBlocks).toHaveLength(0);
    expect(prismaMock.matches.get(seeded.matchId)?.status).toBe('ACTIVE');
    expect(blockedEvents).toHaveLength(0);

    // 3. Report on revealed JOURNEY_ANSWER (COMPLETED tier) with default alsoBlock=true -> 201 + block + close + event
    const revealedReportRes = await request(app.getHttpServer())
      .post('/api/v1/safety/reports')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .send({
        reportedUserId: david.userId,
        contextType: 'JOURNEY_ANSWER',
        contextId: seeded.davidAns1Id,
        reason: 'HARASSMENT',
        details: 'Propos déplacés après révélation',
      })
      .expect(201);

    expect(revealedReportRes.body).toEqual({
      reportId: expect.any(String),
      status: 'OPEN',
      blocked: true,
      createdAt: expect.any(String),
    });
    expect(prismaMock.reports.size).toBe(2);
    expect(prismaMock.userBlocks).toHaveLength(1);
    expect(prismaMock.userBlocks[0]).toMatchObject({
      blockerUserId: sarah.userId,
      blockedUserId: david.userId,
    });
    expect(prismaMock.matches.get(seeded.matchId)?.status).toBe('BLOCKED');
    expect(prismaMock.matches.get(seeded.matchId)?.closedById).toBe(sarah.userId);
    expect(prismaMock.duoJourneys.get(seeded.journeyId)?.status).toBe('BLOCKED');
    expect(prismaMock.conversations.get(seeded.convId)?.isReadOnly).toBe(true);

    expect(blockedEvents).toHaveLength(1);
    expect(blockedEvents[0].payload).toEqual({
      blockerUserId: sarah.userId,
      blockedUserId: david.userId,
      affectedMatchIds: [seeded.matchId],
      affectedJourneyIds: [seeded.journeyId],
      affectedConversationIds: [seeded.convId],
    });
  });

  it('exports strictly caller own data without leaking partner answers even in active or completed tiers (R1 + R4)', async () => {
    const sarah = await registerAndVerifyUser('sarah@exemple.fr');
    const david = await registerAndVerifyUser('david@exemple.fr');
    const seeded = seedSharedDuoScenario(sarah.userId, david.userId);

    const exportRes = await request(app.getHttpServer())
      .get('/api/v1/safety/account/export')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .expect(200);

    expect(exportRes.body.exportedAt).toEqual(expect.any(String));
    expect(exportRes.body.account).toEqual({
      id: sarah.userId,
      email: 'sarah@exemple.fr',
      role: 'USER',
      status: 'ACTIVE',
      emailVerified: true,
      phoneVerified: false,
      hasCompletedProfile: true,
      createdAt: expect.any(String),
    });
    expect(exportRes.body.profile).toMatchObject({
      userId: sarah.userId,
      displayName: 'Sarah',
      bio: 'Bio privée de Sarah',
      city: 'Lyon',
      countryCode: 'FR',
      hasCoordinates: true,
      searchRadiusKm: 30,
      gender: 'WOMAN',
      relationshipMode: 'DATING',
      faithPreference: 'WITHOUT_FAITH',
      isDiscoverable: true,
    });
    expect(exportRes.body.profile.latitude).toBeUndefined();
    expect(exportRes.body.profile.longitude).toBeUndefined();
    expect(exportRes.body.consents).toHaveLength(3);

    expect(exportRes.body.ownAnswers).toHaveLength(1);
    expect(exportRes.body.ownAnswers[0]).toEqual({
      journeyId: seeded.journeyId,
      tierNumber: 1,
      promptText: 'Quelle valeur guide le plus vos décisions ?',
      selectedOptionLabel: 'L’honnêteté avant tout',
      textResponse: 'Réponse personnelle de Sarah palier 1',
      submittedAt: expect.any(String),
    });

    expect(exportRes.body.ownMessages).toHaveLength(1);
    expect(exportRes.body.ownMessages[0]).toEqual({
      conversationId: seeded.convId,
      body: 'Bonjour David, ravie de te rencontrer !',
      createdAt: expect.any(String),
    });

    const serialized = JSON.stringify(exportRes.body);
    expect(serialized).not.toContain('SECRET_PARTNER_ANSWER_TIER1_DAVID');
    expect(serialized).not.toContain('SECRET_UNREVEALED_ANSWER_TIER2_DAVID');
    expect(serialized).not.toContain('MESSAGE_PRIVE_DE_DAVID_NE_PAS_EXPORTER');
  });

  it('deletes and anonymizes account, purges tokens/codes/consents/suggestions, closes relations, and renders login & refresh unusable (R4)', async () => {
    const sarah = await registerAndVerifyUser('sarah@exemple.fr', 'MotDePasseTresSur2026!');
    const david = await registerAndVerifyUser('david@exemple.fr', 'MotDePasseTresSur2026!');
    const seeded = seedSharedDuoScenario(sarah.userId, david.userId);

    // Wrong confirmationText -> 400 VALIDATION_ERROR
    const badConfirmRes = await request(app.getHttpServer())
      .post('/api/v1/safety/account/delete')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .send({
        currentPassword: 'MotDePasseTresSur2026!',
        confirmationText: 'supprimer',
      })
      .expect(400);
    expect(badConfirmRes.body.errorCode).toBe('VALIDATION_ERROR');

    // Wrong currentPassword -> 401 UNAUTHORIZED
    const badPasswordRes = await request(app.getHttpServer())
      .post('/api/v1/safety/account/delete')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .send({
        currentPassword: 'WrongPassword2026!',
        confirmationText: 'SUPPRIMER',
      })
      .expect(401);
    expect(badPasswordRes.body.errorCode).toBe('UNAUTHORIZED');

    // Valid deletion -> 204
    await request(app.getHttpServer())
      .post('/api/v1/safety/account/delete')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .send({
        currentPassword: 'MotDePasseTresSur2026!',
        confirmationText: 'SUPPRIMER',
      })
      .expect(204);

    // Verify user & profile anonymized
    const deletedUser = prismaMock.users.get(sarah.userId);
    expect(deletedUser?.status).toBe('DELETED');
    expect(deletedUser?.email).toBe(`deleted-${sarah.userId}@deleted.oanyeh.local`);
    expect(deletedUser?.phoneE164).toBeNull();
    expect(deletedUser?.deletedAt).toBeInstanceOf(Date);

    const deletedProfile = prismaMock.profiles.get(sarah.userId);
    expect(deletedProfile?.displayName).toBe('Compte supprimé');
    expect(deletedProfile?.bio).toBeNull();
    expect(deletedProfile?.city).toBeNull();
    expect(deletedProfile?.latitude).toBeNull();
    expect(deletedProfile?.longitude).toBeNull();
    expect(deletedProfile?.isDiscoverable).toBe(false);

    // Verify VerificationCode, UserConsent, DailySuggestion purged for Sarah (while David's consents remain)
    expect(
      Array.from(prismaMock.verificationCodes.values()).filter((c) => c.userId === sarah.userId),
    ).toHaveLength(0);
    expect(prismaMock.consents.filter((c) => c.userId === sarah.userId)).toHaveLength(0);
    expect(prismaMock.consents.filter((c) => c.userId === david.userId)).toHaveLength(3);
    expect(prismaMock.dailySuggestions).toHaveLength(0);

    // Verify all refresh tokens for Sarah revoked
    const sarahRefreshTokens = Array.from(prismaMock.refreshTokens.values()).filter(
      (t) => t.userId === sarah.userId,
    );
    expect(sarahRefreshTokens.length).toBeGreaterThan(0);
    expect(sarahRefreshTokens.every((t) => t.revokedAt !== null)).toBe(true);

    // Verify shared relations closed and AccountDeletedEvent emitted
    expect(prismaMock.matches.get(seeded.matchId)?.status).toBe('BLOCKED');
    expect(prismaMock.duoJourneys.get(seeded.journeyId)?.status).toBe('BLOCKED');
    expect(prismaMock.conversations.get(seeded.convId)?.isReadOnly).toBe(true);
    expect(deletedEvents).toHaveLength(1);
    expect(deletedEvents[0].payload).toEqual({
      userId: sarah.userId,
      affectedMatchIds: [seeded.matchId],
      affectedJourneyIds: [seeded.journeyId],
      affectedConversationIds: [seeded.convId],
    });

    // Subsequent login with old email fails (401)
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'sarah@exemple.fr',
        password: 'MotDePasseTresSur2026!',
      })
      .expect(401);

    // Subsequent login with anonymized email also fails (401)
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: `deleted-${sarah.userId}@deleted.oanyeh.local`,
        password: 'MotDePasseTresSur2026!',
      })
      .expect(401);

    // Subsequent refresh token rotation fails (401)
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({
        refreshToken: sarah.refreshToken,
      })
      .expect(401);

    // Still-unexpired accessToken of deleted user cannot report or export (403 ACCOUNT_SUSPENDED)
    const deletedReportRes = await request(app.getHttpServer())
      .post('/api/v1/safety/reports')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .send({
        reportedUserId: david.userId,
        contextType: 'PROFILE',
        reason: 'HARASSMENT',
      })
      .expect(403);
    expect(deletedReportRes.body.errorCode).toBe('ACCOUNT_SUSPENDED');

    const deletedExportRes = await request(app.getHttpServer())
      .get('/api/v1/safety/account/export')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .expect(403);
    expect(deletedExportRes.body.errorCode).toBe('ACCOUNT_SUSPENDED');
  });
});
