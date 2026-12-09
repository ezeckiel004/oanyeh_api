import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { AccountRole, AccountStatus } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { EnvConfig } from '../../src/shared/config/env.schema';
import {
  ACCOUNT_STATUS_CHANGED_EVENT,
  AccountStatusChangedEvent,
} from '../../src/shared/events/account.events';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { createTestAccessToken } from '../helpers/jwt.helper';
import { InMemoryAdminPrismaMock } from './in-memory-admin-prisma';

describe('Admin Module HTTP Integration (/api/v1/admin/*)', () => {
  let app: INestApplication;
  let jwtSecret: string;
  let eventEmitter: EventEmitter2;

  const prismaMock = new InMemoryAdminPrismaMock();
  const statusChangedEvents: AccountStatusChangedEvent[] = [];

  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    onModuleDestroy: jest.fn(),
  };

  const ADMIN_ID = '10000000-0000-4000-8000-000000000001';
  const MODERATOR_ID = '10000000-0000-4000-8000-000000000002';
  const USER_ID = '10000000-0000-4000-8000-000000000003';
  const TARGET_USER_ID = '10000000-0000-4000-8000-000000000004';
  const REPORTER_ID = '10000000-0000-4000-8000-000000000005';

  function tokenFor(
    userId: string,
    role: AccountRole,
    status: AccountStatus = AccountStatus.ACTIVE,
  ) {
    return createTestAccessToken(
      {
        sub: userId,
        email: `${role.toLowerCase()}@oanyeh.local`,
        role,
        status,
      },
      jwtSecret,
    );
  }

  function seedBaseUsers(): void {
    const now = new Date('2026-11-29T09:00:00.000Z');
    const entries: Array<[string, AccountRole]> = [
      [ADMIN_ID, AccountRole.ADMIN],
      [MODERATOR_ID, AccountRole.MODERATOR],
      [USER_ID, AccountRole.USER],
      [TARGET_USER_ID, AccountRole.USER],
      [REPORTER_ID, AccountRole.USER],
    ];

    for (const [id, role] of entries) {
      prismaMock.users.set(id, {
        id,
        email: `${id}@oanyeh.local`,
        phoneE164: null,
        passwordHash: 'hash',
        birthDate: new Date('1994-01-01T00:00:00.000Z'),
        role,
        status: AccountStatus.ACTIVE,
        emailVerifiedAt: now,
        phoneVerifiedAt: null,
        suspendedUntil: null,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    prismaMock.profiles.set(TARGET_USER_ID, {
      userId: TARGET_USER_ID,
      displayName: 'David',
      bio: 'Profil signalé pour test modération',
      isDiscoverable: true,
    });

    prismaMock.refreshTokens.set('rt-1', {
      id: '91000000-0000-4000-8000-000000000001',
      userId: TARGET_USER_ID,
      tokenFamilyId: '92000000-0000-4000-8000-000000000001',
      tokenHash: 'hash-1',
      expiresAt: new Date('2026-12-29T09:00:00.000Z'),
      revokedAt: null,
      replacedById: null,
      createdAt: now,
    });
  }

  const validQuestionBody = {
    code: 'T1_VALUES_ADMIN_01',
    tierNumber: 1,
    category: 'VALUES',
    questionType: 'CHOICE_WITH_NOTE',
    withFaith: {
      promptText: 'Comment votre foi éclaire-t-elle vos priorités de vie ?',
      helperText: 'Partagez un exemple concret.',
      options: [
        { optionKey: 'PRAYER', label: 'Par la prière et le discernement', orderIndex: 1 },
        { optionKey: 'SERVICE', label: 'Par le service envers les autres', orderIndex: 2 },
      ],
    },
    withoutFaith: {
      promptText: 'Quelles valeurs orientent vos priorités de vie ?',
      helperText: 'Partagez un exemple concret.',
      options: [
        { optionKey: 'REFLECTION', label: 'Par la réflexion personnelle', orderIndex: 1 },
        { optionKey: 'SERVICE', label: 'Par l’entraide et le service', orderIndex: 2 },
      ],
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue(redisMock)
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

    jwtSecret = moduleRef
      .get<ConfigService<EnvConfig, true>>(ConfigService)
      .get('JWT_ACCESS_SECRET', { infer: true });

    eventEmitter = moduleRef.get(EventEmitter2);
    eventEmitter.on(ACCOUNT_STATUS_CHANGED_EVENT, (event: AccountStatusChangedEvent) => {
      statusChangedEvents.push(event);
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
    statusChangedEvents.length = 0;
    seedBaseUsers();
    jest.clearAllMocks();
  });

  it('rejects unauthenticated requests with 401 and blocks USER / MODERATOR per strict RBAC', async () => {
    const sampleUuid = '20000000-0000-4000-8000-000000000001';
    const userToken = tokenFor(USER_ID, AccountRole.USER);
    const modToken = tokenFor(MODERATOR_ID, AccountRole.MODERATOR);

    // Unauthenticated -> 401
    await request(app.getHttpServer()).get('/api/v1/admin/questions').expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/reports').expect(401);

    // USER blocked with 403 FORBIDDEN on all questions & reports endpoints
    for (const req of [
      request(app.getHttpServer())
        .get('/api/v1/admin/questions')
        .set('Authorization', `Bearer ${userToken}`),
      request(app.getHttpServer())
        .post('/api/v1/admin/questions')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validQuestionBody),
      request(app.getHttpServer())
        .patch(`/api/v1/admin/questions/${sampleUuid}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tierNumber: 2 }),
      request(app.getHttpServer())
        .patch(`/api/v1/admin/questions/${sampleUuid}/status`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ status: 'PUBLISHED' }),
      request(app.getHttpServer())
        .get('/api/v1/admin/reports')
        .set('Authorization', `Bearer ${userToken}`),
      request(app.getHttpServer())
        .get(`/api/v1/admin/reports/${sampleUuid}`)
        .set('Authorization', `Bearer ${userToken}`),
      request(app.getHttpServer())
        .patch(`/api/v1/admin/reports/${sampleUuid}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ status: 'RESOLVED', moderationAction: 'NONE' }),
    ]) {
      const res = await req.expect(403);
      expect(res.body.errorCode).toBe('FORBIDDEN');
    }

    // MODERATOR blocked on /admin/questions* (403) but allowed on /admin/reports* (200)
    const modQuestionsRes = await request(app.getHttpServer())
      .get('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(403);
    expect(modQuestionsRes.body.errorCode).toBe('FORBIDDEN');

    await request(app.getHttpServer())
      .post('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${modToken}`)
      .send(validQuestionBody)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);
  });

  it('enforces R3 dual variants on question creation, update, and publication', async () => {
    const adminToken = tokenFor(ADMIN_ID, AccountRole.ADMIN);

    // Creation refused without WITHOUT_FAITH variant -> 400 VALIDATION_ERROR
    const missingWithoutFaithRes = await request(app.getHttpServer())
      .post('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'T1_INCOMPLETE',
        tierNumber: 1,
        category: 'VALUES',
        questionType: 'SINGLE_CHOICE',
        withFaith: validQuestionBody.withFaith,
      })
      .expect(400);
    expect(missingWithoutFaithRes.body.errorCode).toBe('VALIDATION_ERROR');
    expect(prismaMock.questions.size).toBe(0);

    // Creation with < 2 options on SINGLE_CHOICE -> 400 VALIDATION_ERROR
    await request(app.getHttpServer())
      .post('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...validQuestionBody,
        questionType: 'SINGLE_CHOICE',
        withoutFaith: {
          promptText: 'Question sans foi avec une seule option',
          options: [{ optionKey: 'ONLY', label: 'Une seule', orderIndex: 1 }],
        },
      })
      .expect(400);

    // Valid creation -> 201 DRAFT
    const createdRes = await request(app.getHttpServer())
      .post('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validQuestionBody)
      .expect(201);

    expect(createdRes.body).toMatchObject({
      id: expect.any(String),
      code: 'T1_VALUES_ADMIN_01',
      tierNumber: 1,
      category: 'VALUES',
      questionType: 'CHOICE_WITH_NOTE',
      status: 'DRAFT',
    });
    const createdId = createdRes.body.id as string;

    // Duplicate code -> 409 CONFLICT
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validQuestionBody)
      .expect(409);
    expect(dupRes.body.errorCode).toBe('CONFLICT');

    // List questions with filters
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/admin/questions?tierNumber=1&status=DRAFT&page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.pagination.total).toBe(1);

    // Update using uppercase UUID (normalized)
    const updateRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/questions/${createdId.toUpperCase()}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        tierNumber: 2,
        withoutFaith: {
          promptText: 'Texte mis à jour pour la variante sans foi',
          helperText: null,
          options: [
            { optionKey: 'REFLECTION', label: 'Réflexion', orderIndex: 1 },
            { optionKey: 'ACTION', label: 'Action concrète', orderIndex: 2 },
          ],
        },
      })
      .expect(200);
    expect(updateRes.body.tierNumber).toBe(2);
    expect(updateRes.body.withoutFaith.promptText).toBe(
      'Texte mis à jour pour la variante sans foi',
    );

    // Publish valid dual-variant question -> 200 PUBLISHED
    const publishRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/questions/${createdId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PUBLISHED' })
      .expect(200);
    expect(publishRes.body.status).toBe('PUBLISHED');

    // Seed an incomplete DRAFT missing WITHOUT_FAITH and verify publication is blocked (400)
    const incompleteId = '22222222-2222-4222-8222-222222222222';
    prismaMock.questions.set(incompleteId, {
      id: incompleteId,
      code: 'T3_MISSING_VARIANT',
      tierNumber: 3,
      category: 'VALUES',
      questionType: 'OPEN_TEXT',
      status: 'DRAFT',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    prismaMock.questionVariants.push({
      id: '23333333-3333-4333-8333-333333333333',
      questionId: incompleteId,
      faithMode: 'WITH_FAITH',
      promptText: 'Seulement la variante avec foi existe',
      helperText: null,
    });

    const blockedPublishRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/questions/${incompleteId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PUBLISHED' })
      .expect(400);
    expect(blockedPublishRes.body.errorCode).toBe('VALIDATION_ERROR');
  });

  it('enforces R1 on report detail (only reportedSnippet, never unrevealed answers) and creates immutable ModerationLog on SUSPEND_USER & BAN_USER', async () => {
    const modToken = tokenFor(MODERATOR_ID, AccountRole.MODERATOR);
    const adminToken = tokenFor(ADMIN_ID, AccountRole.ADMIN);
    const now = new Date('2026-11-29T09:30:00.000Z');

    const matchId = '30000000-0000-4000-8000-000000000001';
    const journeyId = '40000000-0000-4000-8000-000000000001';
    const tier1Id = '50000000-0000-4000-8000-000000000001';
    const tier2Id = '50000000-0000-4000-8000-000000000002';
    const revealedAnsId = '60000000-0000-4000-8000-000000000001';
    const otherRevealedAnsId = '60000000-0000-4000-8000-000000000002';
    const unrevealedAnsId = '60000000-0000-4000-8000-000000000003';
    const convId = '70000000-0000-4000-8000-000000000001';
    const msgId = '80000000-0000-4000-8000-000000000001';
    const reportRevealedId = '90000000-0000-4000-8000-000000000001';
    const reportUnrevealedId = '90000000-0000-4000-8000-000000000002';
    const reportChatId = '90000000-0000-4000-8000-000000000003';

    const [userLowId, userHighId] =
      REPORTER_ID < TARGET_USER_ID ? [REPORTER_ID, TARGET_USER_ID] : [TARGET_USER_ID, REPORTER_ID];

    prismaMock.matches.set(matchId, {
      id: matchId,
      userLowId,
      userHighId,
      status: 'ACTIVE',
      closedAt: null,
      closedById: null,
    });
    prismaMock.duoJourneys.set(journeyId, {
      id: journeyId,
      matchId,
      participantAId: REPORTER_ID,
      participantBId: TARGET_USER_ID,
      status: 'ACTIVE',
    });
    prismaMock.tierProgresses.set(tier1Id, {
      id: tier1Id,
      journeyId,
      tierNumber: 1,
      status: 'COMPLETED',
    });
    prismaMock.tierProgresses.set(tier2Id, {
      id: tier2Id,
      journeyId,
      tierNumber: 2,
      status: 'IN_PROGRESS',
    });
    prismaMock.journeyAnswers.set(revealedAnsId, {
      id: revealedAnsId,
      journeyId,
      tierProgressId: tier1Id,
      authorUserId: TARGET_USER_ID,
      selectedOptionKey: 'HONESTY',
      textResponse: 'REPORTED_REVEALED_ANSWER_SNIPPET',
    });
    prismaMock.journeyAnswers.set(otherRevealedAnsId, {
      id: otherRevealedAnsId,
      journeyId,
      tierProgressId: tier1Id,
      authorUserId: REPORTER_ID,
      selectedOptionKey: 'KINDNESS',
      textResponse: 'UNREPORTED_OTHER_ANSWER_NEVER_EXPOSE',
    });
    prismaMock.journeyAnswers.set(unrevealedAnsId, {
      id: unrevealedAnsId,
      journeyId,
      tierProgressId: tier2Id,
      authorUserId: TARGET_USER_ID,
      selectedOptionKey: null,
      textResponse: 'SECRET_UNREVEALED_TIER2_ANSWER_NEVER_EXPOSE',
    });
    prismaMock.conversations.set(convId, {
      id: convId,
      matchId,
      participantAId: REPORTER_ID,
      participantBId: TARGET_USER_ID,
      isReadOnly: false,
    });
    prismaMock.messages.set(msgId, {
      id: msgId,
      conversationId: convId,
      senderId: TARGET_USER_ID,
      body: 'Message signalé dans le chat',
    });

    prismaMock.reports.set(reportRevealedId, {
      id: reportRevealedId,
      reporterId: REPORTER_ID,
      reportedUserId: TARGET_USER_ID,
      contextType: 'JOURNEY_ANSWER',
      contextId: revealedAnsId,
      reason: 'INAPPROPRIATE_CONTENT',
      details: 'Contenu inapproprié après révélation',
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });
    prismaMock.reports.set(reportUnrevealedId, {
      id: reportUnrevealedId,
      reporterId: REPORTER_ID,
      reportedUserId: TARGET_USER_ID,
      contextType: 'JOURNEY_ANSWER',
      contextId: unrevealedAnsId,
      reason: 'HARASSMENT',
      details: null,
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });
    prismaMock.reports.set(reportChatId, {
      id: reportChatId,
      reporterId: REPORTER_ID,
      reportedUserId: TARGET_USER_ID,
      contextType: 'CHAT_MESSAGE',
      contextId: msgId,
      reason: 'HARASSMENT',
      details: 'Insultes répétées',
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });

    // List reports (MODERATOR)
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/admin/reports?status=OPEN&page=1&limit=20')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);
    expect(listRes.body.items).toHaveLength(3);

    // Detail on revealed JOURNEY_ANSWER -> only that reported answer snippet, never other answers
    const detailRevealedRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/reports/${reportRevealedId.toUpperCase()}`)
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);
    expect(detailRevealedRes.body.reportedSnippet).toBe(
      '[HONESTY] REPORTED_REVEALED_ANSWER_SNIPPET',
    );
    const serializedRevealed = JSON.stringify(detailRevealedRes.body);
    expect(serializedRevealed).not.toContain('UNREPORTED_OTHER_ANSWER_NEVER_EXPOSE');
    expect(serializedRevealed).not.toContain('SECRET_UNREVEALED_TIER2_ANSWER_NEVER_EXPOSE');

    // Defensive R1: unrevealed JOURNEY_ANSWER snippet is null
    const detailUnrevealedRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/reports/${reportUnrevealedId}`)
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);
    expect(detailUnrevealedRes.body.reportedSnippet).toBeNull();
    expect(JSON.stringify(detailUnrevealedRes.body)).not.toContain(
      'SECRET_UNREVEALED_TIER2_ANSWER_NEVER_EXPOSE',
    );

    // Resolve with SUSPEND_USER (7 days) -> ModerationLog + suspended user + revoked tokens + AccountStatusChangedEvent
    const suspendRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/reports/${reportRevealedId}`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({
        status: 'RESOLVED',
        moderationAction: 'SUSPEND_USER',
        moderatorNote: 'Suspension 7 jours pour propos déplacés',
        suspensionDays: 7,
      })
      .expect(200);

    expect(suspendRes.body).toMatchObject({
      reportId: reportRevealedId,
      status: 'RESOLVED',
      moderationAction: 'SUSPEND_USER',
      moderatorNote: 'Suspension 7 jours pour propos déplacés',
    });
    expect(suspendRes.body.resolvedAt).toEqual(expect.any(String));

    expect(prismaMock.moderationLogs).toHaveLength(1);
    expect(prismaMock.moderationLogs[0]).toMatchObject({
      reportId: reportRevealedId,
      actorId: MODERATOR_ID,
      targetUserId: TARGET_USER_ID,
      action: 'SUSPEND_USER',
      reasonCode: 'INAPPROPRIATE_CONTENT',
    });
    expect(prismaMock.users.get(TARGET_USER_ID)?.status).toBe('SUSPENDED');
    expect(prismaMock.users.get(TARGET_USER_ID)?.suspendedUntil).toBeInstanceOf(Date);
    expect(prismaMock.profiles.get(TARGET_USER_ID)?.isDiscoverable).toBe(false);
    expect(prismaMock.refreshTokens.get('rt-1')?.revokedAt).toBeInstanceOf(Date);
    expect(statusChangedEvents).toHaveLength(1);
    expect(statusChangedEvents[0].payload).toEqual({
      userId: TARGET_USER_ID,
      status: 'SUSPENDED',
    });

    // Re-resolving already RESOLVED report -> 409 CONFLICT
    const conflictRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/reports/${reportRevealedId}`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({
        status: 'DISMISSED',
        moderationAction: 'NONE',
      })
      .expect(409);
    expect(conflictRes.body.errorCode).toBe('CONFLICT');

    // Resolve chat report with BAN_USER -> closes Match, DuoJourney, Conversation + AccountStatusChangedEvent
    const banRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/reports/${reportChatId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        moderationAction: 'BAN_USER',
        moderatorNote: 'Bannissement définitif',
      })
      .expect(200);

    expect(banRes.body.reportedSnippet).toBe('Message signalé dans le chat');
    expect(banRes.body.moderationAction).toBe('BAN_USER');
    expect(prismaMock.moderationLogs).toHaveLength(2);
    expect(prismaMock.users.get(TARGET_USER_ID)?.status).toBe('BANNED');
    expect(prismaMock.matches.get(matchId)?.status).toBe('BLOCKED');
    expect(prismaMock.duoJourneys.get(journeyId)?.status).toBe('BLOCKED');
    expect(prismaMock.conversations.get(convId)?.isReadOnly).toBe(true);
    expect(statusChangedEvents).toHaveLength(2);
    expect(statusChangedEvents[1].payload).toEqual({
      userId: TARGET_USER_ID,
      status: 'BANNED',
    });
  });

  it('handles PROFILE report snippet, OPEN_TEXT question, invalid UUIDs (400), and missing resources (404)', async () => {
    const adminToken = tokenFor(ADMIN_ID, AccountRole.ADMIN);
    const modToken = tokenFor(MODERATOR_ID, AccountRole.MODERATOR);
    const now = new Date('2026-11-29T09:45:00.000Z');

    // Invalid UUIDs -> 400 VALIDATION_ERROR
    await request(app.getHttpServer())
      .patch('/api/v1/admin/questions/not-a-uuid')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ tierNumber: 2 })
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/v1/admin/reports/not-a-uuid')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(400);

    // Nonexistent report -> 404 NOT_FOUND
    await request(app.getHttpServer())
      .get('/api/v1/admin/reports/99999999-9999-4999-8999-999999999999')
      .set('Authorization', `Bearer ${modToken}`)
      .expect(404);

    // OPEN_TEXT question creation -> 201
    const openTextRes = await request(app.getHttpServer())
      .post('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'T5_OPEN_ADMIN_01',
        tierNumber: 5,
        category: 'FUTURE_PLANS',
        questionType: 'OPEN_TEXT',
        withFaith: {
          promptText: 'Comment voyez-vous votre avenir spirituel commun ?',
          helperText: null,
          options: [],
        },
        withoutFaith: {
          promptText: 'Comment voyez-vous votre avenir commun dans 5 ans ?',
          helperText: null,
          options: [],
        },
      })
      .expect(201);
    expect(openTextRes.body.questionType).toBe('OPEN_TEXT');
    expect(openTextRes.body.withFaith.options).toEqual([]);

    // PROFILE report detail -> returns profile displayName + bio snippet
    const profileReportId = '95000000-0000-4000-8000-000000000001';
    prismaMock.reports.set(profileReportId, {
      id: profileReportId,
      reporterId: REPORTER_ID,
      reportedUserId: TARGET_USER_ID,
      contextType: 'PROFILE',
      contextId: null,
      reason: 'SPAM_SCAM',
      details: 'Bio commerciale',
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });

    const profileDetailRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/reports/${profileReportId}`)
      .set('Authorization', `Bearer ${modToken}`)
      .expect(200);
    expect(profileDetailRes.body.reportedSnippet).toBe(
      'David : Profil signalé pour test modération',
    );
  });

  it('rejects explicit null fields on PATCH /admin/questions/:questionId with 400 VALIDATION_ERROR', async () => {
    const adminToken = tokenFor(ADMIN_ID, AccountRole.ADMIN);

    const createdRes = await request(app.getHttpServer())
      .post('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validQuestionBody)
      .expect(201);
    const questionId = createdRes.body.id as string;

    for (const invalidPatch of [
      { tierNumber: null },
      { category: null },
      { questionType: null },
      { withFaith: null },
      { withoutFaith: null },
    ]) {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/admin/questions/${questionId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(invalidPatch)
        .expect(400);
      expect(res.body.errorCode).toBe('VALIDATION_ERROR');
    }
  });

  it('blocks BANNED -> SUSPENDED downgrade (409 CONFLICT) and rejects concurrent double report resolution (409 CONFLICT)', async () => {
    const adminToken = tokenFor(ADMIN_ID, AccountRole.ADMIN);
    const modToken = tokenFor(MODERATOR_ID, AccountRole.MODERATOR);
    const now = new Date('2026-11-29T09:50:00.000Z');

    // 1. Target user is already BANNED -> SUSPEND_USER must fail with 409 CONFLICT
    const existingTarget = prismaMock.users.get(TARGET_USER_ID)!;
    prismaMock.users.set(TARGET_USER_ID, { ...existingTarget, status: AccountStatus.BANNED });

    const downgradeReportId = '96000000-0000-4000-8000-000000000001';
    prismaMock.reports.set(downgradeReportId, {
      id: downgradeReportId,
      reporterId: REPORTER_ID,
      reportedUserId: TARGET_USER_ID,
      contextType: 'PROFILE',
      contextId: null,
      reason: 'HARASSMENT',
      details: null,
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });

    const downgradeRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/reports/${downgradeReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        moderationAction: 'SUSPEND_USER',
        suspensionDays: 7,
      })
      .expect(409);
    expect(downgradeRes.body.errorCode).toBe('CONFLICT');
    expect(prismaMock.users.get(TARGET_USER_ID)?.status).toBe('BANNED');
    expect(prismaMock.moderationLogs).toHaveLength(0);

    // 2. Concurrent resolution of the same OPEN report -> exactly one 200 and one 409 CONFLICT
    prismaMock.users.set(TARGET_USER_ID, { ...existingTarget, status: AccountStatus.ACTIVE });
    const concurrentReportId = '97000000-0000-4000-8000-000000000001';
    prismaMock.reports.set(concurrentReportId, {
      id: concurrentReportId,
      reporterId: REPORTER_ID,
      reportedUserId: TARGET_USER_ID,
      contextType: 'PROFILE',
      contextId: null,
      reason: 'SPAM_SCAM',
      details: null,
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });

    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .patch(`/api/v1/admin/reports/${concurrentReportId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'RESOLVED', moderationAction: 'WARNING' }),
      request(app.getHttpServer())
        .patch(`/api/v1/admin/reports/${concurrentReportId}`)
        .set('Authorization', `Bearer ${modToken}`)
        .send({ status: 'DISMISSED', moderationAction: 'NONE' }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    expect(prismaMock.moderationLogs).toHaveLength(1);
  });
});
