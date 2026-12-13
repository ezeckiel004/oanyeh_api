import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Test } from '@nestjs/testing';
import { AccountRole, AccountStatus, JourneyStatus, MatchMode, MatchStatus } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { EnvConfig } from '../../src/shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../src/shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../src/shared/domain/ports/domain-event-bus.port';
import { AccountBlockedEvent, AccountDeletedEvent } from '../../src/shared/events/account.events';
import {
  JourneyPartnerAnsweredEvent,
  JourneyTierRevealedEvent,
} from '../../src/shared/events/journey.events';
import { MatchCreatedEvent } from '../../src/shared/events/matching.events';
import { SummaryReadyEvent } from '../../src/shared/events/summary.events';
import { LlmJsonClient } from '../../src/shared/infrastructure/ai/llm-json.client';
import { PiiRedactingLogger } from '../../src/shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../src/shared/infrastructure/redis/redis.service';
import { createTestAccessToken } from '../helpers/jwt.helper';
import { InMemoryChatPrismaMock } from './in-memory-chat-prisma';
import { TestSocketIoClient } from './test-socket-client';

describe('Chat Module HTTP + WebSocket Integration (/api/v1/conversations* & /realtime)', () => {
  jest.setTimeout(30000);
  let app: INestApplication;
  let baseUrl: string;
  let jwtSecret: string;
  let eventBus: IDomainEventBus;

  const prismaMock = new InMemoryChatPrismaMock();
  let testCounter = 0;
  let currentNow = new Date('2026-11-28T12:00:00.000Z');
  const fixedClock: IClock = {
    now: () => new Date(currentNow.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };
  const redisMock = {
    ping: jest.fn().mockResolvedValue(true),
    getClient: jest.fn().mockReturnValue(null),
    onModuleDestroy: jest.fn(),
  };

  const capturedLogLines: string[] = [];
  const spyLogger = new PiiRedactingLogger((line) => {
    capturedLogLines.push(line);
  }, 'test');

  const SARAH_ID = '11111111-1111-4111-8111-111111111111';
  const DAVID_ID = '22222222-2222-4222-8222-222222222222';
  const STRANGER_ID = '99999999-9999-4999-8999-999999999999';
  const MATCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const CONV_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const JOURNEY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  const openClients: TestSocketIoClient[] = [];

  function makeToken(userId: string, status: AccountStatus = AccountStatus.ACTIVE): string {
    return createTestAccessToken(
      {
        sub: userId,
        email: `user-${userId.slice(0, 6)}@oanyeh.local`,
        role: AccountRole.USER,
        status,
      },
      jwtSecret,
    );
  }

  function authHeader(userId: string): string {
    return `Bearer ${makeToken(userId)}`;
  }

  function seedActivePair(): void {
    prismaMock.seedUser(SARAH_ID, {
      displayName: 'Sarah',
      city: 'Paris',
      latitude: 48.8566,
      longitude: 2.3522,
    });
    prismaMock.seedUser(DAVID_ID, {
      displayName: 'David',
      city: 'Lyon',
      latitude: 45.764,
      longitude: 4.8357,
    });
    prismaMock.seedUser(STRANGER_ID, { displayName: 'Intrus' });

    prismaMock.matches.set(MATCH_ID, {
      id: MATCH_ID,
      userLowId: SARAH_ID,
      userHighId: DAVID_ID,
      effectiveMode: MatchMode.DATING,
      status: MatchStatus.ACTIVE,
      matchedAt: new Date('2026-11-28T10:00:00.000Z'),
    });
    prismaMock.conversations.set(CONV_ID, {
      id: CONV_ID,
      matchId: MATCH_ID,
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      isReadOnly: false,
      lastMessageAt: null,
      createdAt: new Date('2026-11-28T10:00:00.000Z'),
    });
    prismaMock.journeys.set(JOURNEY_ID, {
      id: JOURNEY_ID,
      matchId: MATCH_ID,
      participantAId: SARAH_ID,
      participantBId: DAVID_ID,
      status: JourneyStatus.ACTIVE,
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
      .overrideProvider(LlmJsonClient)
      .useValue({
        provider: 'heuristic',
        isConfigured: false,
        generateJson: jest.fn(),
        generateText: jest.fn(),
      })
      .overrideProvider(PiiRedactingLogger)
      .useValue(spyLogger)
      .compile();

    app = moduleRef.createNestApplication({ logger: spyLogger });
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

    const configService = app.get<ConfigService<EnvConfig, true>>(ConfigService);
    jwtSecret = configService.get('JWT_ACCESS_SECRET', { infer: true });
    eventBus = moduleRef.get(DOMAIN_EVENT_BUS);
  });

  afterAll(async () => {
    for (const c of openClients) {
      c.close();
    }
    await app.close();
  });

  beforeEach(() => {
    testCounter += 1;
    prismaMock.reset();
    capturedLogLines.length = 0;
    currentNow = new Date(Date.UTC(2026, 10, 28, 12, testCounter, 0));
  });

  afterEach(() => {
    while (openClients.length > 0) {
      openClients.pop()!.close();
    }
  });

  it('rejects unauthenticated REST requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/conversations').expect(401);
    await request(app.getHttpServer()).get(`/api/v1/conversations/${CONV_ID}/messages`).expect(401);
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/messages`)
      .send({ body: 'Salut' })
      .expect(401);
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/read`)
      .send({ lastReadMessageId: CONV_ID })
      .expect(401);
  });

  it('supports REST conversation listing, cursor pagination, message sending, read receipts, access denial, and R7 redaction', async () => {
    seedActivePair();

    // Seed 35 messages from David -> Sarah with ascending timestamps
    const msgIds: string[] = [];
    for (let i = 1; i <= 35; i += 1) {
      const id = `40000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
      msgIds.push(id);
      const createdAt = new Date(Date.UTC(2026, 10, 28, 10, i, 0));
      prismaMock.messages.set(id, {
        id,
        conversationId: CONV_ID,
        senderId: DAVID_ID,
        body: `Message numéro ${i}`,
        readAt: null,
        createdAt,
      });
      prismaMock.conversations.get(CONV_ID)!.lastMessageAt = createdAt;
    }

    // List conversations for Sarah -> unreadCount=35, lastMessage=#35, no lat/lng
    const convListRes = await request(app.getHttpServer())
      .get('/api/v1/conversations')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);

    expect(convListRes.body.items).toHaveLength(1);
    expect(convListRes.body.items[0]).toMatchObject({
      conversationId: CONV_ID,
      matchId: MATCH_ID,
      isReadOnly: false,
      unreadCount: 35,
      lastMessage: {
        messageId: msgIds[34],
        body: 'Message numéro 35',
      },
      partner: {
        userId: DAVID_ID,
        displayName: 'David',
      },
    });
    expect(convListRes.body.items[0].partner.latitude).toBeUndefined();
    expect(convListRes.body.items[0].partner.longitude).toBeUndefined();
    expect(Number.isInteger(convListRes.body.items[0].partner.distanceKm)).toBe(true);

    // Cursor pagination: 15 + 15 + 5
    const page1 = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${CONV_ID.toUpperCase()}/messages?limit=15`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(page1.body.items).toHaveLength(15);
    expect(page1.body.items[0].body).toBe('Message numéro 35');
    expect(page1.body.items[14].body).toBe('Message numéro 21');
    expect(page1.body.hasMore).toBe(true);
    expect(typeof page1.body.nextCursor).toBe('string');

    const page2 = await request(app.getHttpServer())
      .get(
        `/api/v1/conversations/${CONV_ID}/messages?limit=15&cursor=${encodeURIComponent(page1.body.nextCursor as string)}`,
      )
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(page2.body.items).toHaveLength(15);
    expect(page2.body.items[0].body).toBe('Message numéro 20');
    expect(page2.body.hasMore).toBe(true);

    const page3 = await request(app.getHttpServer())
      .get(
        `/api/v1/conversations/${CONV_ID}/messages?limit=15&cursor=${encodeURIComponent(page2.body.nextCursor as string)}`,
      )
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(page3.body.items).toHaveLength(5);
    expect(page3.body.items[4].body).toBe('Message numéro 1');
    expect(page3.body.hasMore).toBe(false);
    expect(page3.body.nextCursor).toBeNull();

    // Invalid cursor -> 400 VALIDATION_ERROR
    const badCursorRes = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${CONV_ID}/messages?cursor=bad_cursor`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(400);
    expect(badCursorRes.body.errorCode).toBe('VALIDATION_ERROR');

    // Third-party stranger denied -> 403 FORBIDDEN
    const strangerRead = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(STRANGER_ID))
      .expect(403);
    expect(strangerRead.body.errorCode).toBe('FORBIDDEN');

    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(STRANGER_ID))
      .send({ body: 'Intrus !' })
      .expect(403);

    // Unknown conversation -> 404 NOT_FOUND
    await request(app.getHttpServer())
      .get('/api/v1/conversations/00000000-0000-4000-8000-000000000000/messages')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(404);

    // Sarah marks up to message #35 as read -> 204, unreadCount drops to 0
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID.toUpperCase()}/read`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ lastReadMessageId: msgIds[34].toUpperCase() })
      .expect(204);

    const afterReadList = await request(app.getHttpServer())
      .get('/api/v1/conversations')
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    expect(afterReadList.body.items[0].unreadCount).toBe(0);

    // Non-existent message in markRead -> 404
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/read`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ lastReadMessageId: '00000000-0000-4000-8000-000000000001' })
      .expect(404);

    // Sarah sends a secret message via REST -> 201, and body is NOT logged in plaintext (R7)
    const secretBody = 'CONFIDENTIEL_MON_MESSAGE_REST_12345';
    const sentRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID.toUpperCase()}/messages`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ body: `  ${secretBody}  ` })
      .expect(201);
    expect(sentRes.body.body).toBe(secretBody);
    expect(sentRes.body.senderId).toBe(SARAH_ID);

    // Rate limit enforcement: 19 more succeed, 21st returns 429 RATE_LIMIT_EXCEEDED
    for (let i = 0; i < 19; i += 1) {
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${CONV_ID}/messages`)
        .set('Authorization', authHeader(SARAH_ID))
        .send({ body: `Burst ${i}` })
        .expect(201);
    }
    const rateLimitRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ body: 'Too fast' })
      .expect(429);
    expect(rateLimitRes.body.errorCode).toBe('RATE_LIMIT_EXCEEDED');

    // Read-only unmatched conversation blocks POST /messages with 403 FORBIDDEN, allows GET /messages
    prismaMock.conversations.get(CONV_ID)!.isReadOnly = true;
    prismaMock.matches.get(MATCH_ID)!.status = MatchStatus.UNMATCHED;
    await request(app.getHttpServer())
      .get(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(DAVID_ID))
      .send({ body: 'After unmatch' })
      .expect(403);

    // R7: Ensure secretBody never appeared in logs
    expect(capturedLogLines.some((line) => line.includes(secretBody))).toBe(false);
  });

  it('validates Socket.IO JWT handshake via auth.token only (R7) and rejects invalid/expired/suspended connections', async () => {
    seedActivePair();

    // 1. Missing auth.token (even if passed in query string -> rejected per R7)
    const tokenSarah = makeToken(SARAH_ID);
    const queryOnlyClient = await TestSocketIoClient.connect(baseUrl, {
      queryToken: tokenSarah,
    });
    openClients.push(queryOnlyClient);
    const queryErr = await queryOnlyClient.waitForEvent<{ errorCode: string }>('system.error');
    expect(queryErr.errorCode).toBe('UNAUTHORIZED');
    await queryOnlyClient.waitForDisconnect();

    // 2. Invalid JWT
    const badJwtClient = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: 'invalid.jwt.token' },
    });
    openClients.push(badJwtClient);
    const badErr = await badJwtClient.waitForEvent<{ errorCode: string }>('system.error');
    expect(badErr.errorCode).toBe('UNAUTHORIZED');
    await badJwtClient.waitForDisconnect();

    // 3. Expired JWT -> TOKEN_EXPIRED
    const expiredJwt = new JwtService({ secret: jwtSecret }).sign(
      {
        sub: SARAH_ID,
        email: 'sarah@oanyeh.local',
        role: AccountRole.USER,
        status: AccountStatus.ACTIVE,
      },
      { expiresIn: -10 },
    );
    const expiredClient = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: expiredJwt },
    });
    openClients.push(expiredClient);
    const expErr = await expiredClient.waitForEvent<{ errorCode: string }>('system.error');
    expect(expErr.errorCode).toBe('TOKEN_EXPIRED');
    await expiredClient.waitForDisconnect();

    // 4. Suspended account in DB -> ACCOUNT_SUSPENDED
    prismaMock.users.get(SARAH_ID)!.status = AccountStatus.SUSPENDED;
    const suspendedClient = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: tokenSarah },
    });
    openClients.push(suspendedClient);
    const suspErr = await suspendedClient.waitForEvent<{ errorCode: string }>('system.error');
    expect(suspErr.errorCode).toBe('ACCOUNT_SUSPENDED');
    await suspendedClient.waitForDisconnect();

    // 5. Valid JWT with Bearer prefix -> system.connected
    prismaMock.users.get(SARAH_ID)!.status = AccountStatus.ACTIVE;
    const validClient = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: `Bearer ${tokenSarah}` },
    });
    openClients.push(validClient);
    const connected = await validClient.waitForEvent<{ userId: string; serverTime: string }>(
      'system.connected',
    );
    expect(connected.userId).toBe(SARAH_ID);
    expect(validClient.isDisconnected()).toBe(false);

    // R7: No JWT token in logs
    expect(capturedLogLines.some((line) => line.includes(tokenSarah))).toBe(false);
  });

  it('delivers realtime chat messages, typing, read receipts, denies third-party access, and enforces R1 + eviction on block/delete', async () => {
    seedActivePair();

    const sarahToken = makeToken(SARAH_ID);
    const davidToken = makeToken(DAVID_ID);
    const strangerToken = makeToken(STRANGER_ID);

    const sarahSocket = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: sarahToken },
    });
    const davidSocket = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: davidToken },
    });
    const strangerSocket = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: strangerToken },
    });
    openClients.push(sarahSocket, davidSocket, strangerSocket);

    await Promise.all([
      sarahSocket.waitForEvent('system.connected'),
      davidSocket.waitForEvent('system.connected'),
      strangerSocket.waitForEvent('system.connected'),
    ]);

    // Third-party user denied joining conversation and journey
    const strangerJoinAck = await strangerSocket.emitWithAck<{ ok: boolean; errorCode?: string }>(
      'chat.join_conversation',
      { conversationId: CONV_ID },
    );
    expect(strangerJoinAck).toMatchObject({ ok: false, errorCode: 'FORBIDDEN' });

    const strangerJourneyAck = await strangerSocket.emitWithAck<{
      ok: boolean;
      errorCode?: string;
    }>('journey.subscribe', { journeyId: JOURNEY_ID });
    expect(strangerJourneyAck).toMatchObject({ ok: false, errorCode: 'FORBIDDEN' });

    // Sarah & David join conversation and journey rooms
    expect(
      await sarahSocket.emitWithAck('chat.join_conversation', {
        conversationId: CONV_ID.toUpperCase(),
      }),
    ).toEqual({ ok: true, data: { conversationId: CONV_ID } });
    expect(
      await davidSocket.emitWithAck('chat.join_conversation', { conversationId: CONV_ID }),
    ).toEqual({ ok: true, data: { conversationId: CONV_ID } });

    expect(await sarahSocket.emitWithAck('journey.subscribe', { journeyId: JOURNEY_ID })).toEqual({
      ok: true,
      data: { journeyId: JOURNEY_ID },
    });
    expect(await davidSocket.emitWithAck('journey.subscribe', { journeyId: JOURNEY_ID })).toEqual({
      ok: true,
      data: { journeyId: JOURNEY_ID },
    });

    // Typing indicator -> David receives, Sarah does not
    const typingPromise = davidSocket.waitForEvent<{
      conversationId: string;
      userId: string;
      isTyping: boolean;
    }>('chat.typing');
    const typingAck = await sarahSocket.emitWithAck('chat.typing', {
      conversationId: CONV_ID,
      isTyping: true,
    });
    expect(typingAck).toEqual({ ok: true });
    expect(await typingPromise).toEqual({
      conversationId: CONV_ID,
      userId: SARAH_ID,
      isTyping: true,
    });

    // Real-time send message -> ack to Sarah + chat.message_created to David
    const wsSecretMessage = 'WS_MESSAGE_SECRET_BODY_999';
    const clientMsgId = '55555555-5555-4555-8555-555555555555';
    const davidMsgPromise = davidSocket.waitForEvent<{
      messageId: string;
      conversationId: string;
      clientMessageId?: string;
      senderId: string;
      body: string;
      createdAt: string;
    }>('chat.message_created');

    const sendAck = await sarahSocket.emitWithAck<{
      ok: boolean;
      data: { messageId: string; clientMessageId?: string; createdAt: string };
    }>('chat.send_message', {
      conversationId: CONV_ID,
      clientMessageId: clientMsgId.toUpperCase(),
      body: `  ${wsSecretMessage}  `,
    });

    expect(sendAck.ok).toBe(true);
    expect(sendAck.data.clientMessageId).toBe(clientMsgId);
    const receivedMsg = await davidMsgPromise;
    expect(receivedMsg).toEqual({
      messageId: sendAck.data.messageId,
      conversationId: CONV_ID,
      clientMessageId: clientMsgId,
      senderId: SARAH_ID,
      senderType: 'USER',
      replyToMessageId: null,
      replyTo: null,
      body: wsSecretMessage,
      createdAt: sendAck.data.createdAt,
    });

    // R7: WS message body not logged in plaintext
    expect(capturedLogLines.some((line) => line.includes(wsSecretMessage))).toBe(false);

    // Mark read via WS -> Sarah receives chat.messages_read
    const sarahReadPromise = sarahSocket.waitForEvent<{
      conversationId: string;
      readerId: string;
      lastReadMessageId: string;
      readAt: string;
    }>('chat.messages_read');

    const markReadAck = await davidSocket.emitWithAck<{ ok: boolean }>('chat.mark_read', {
      conversationId: CONV_ID,
      lastReadMessageId: sendAck.data.messageId,
    });
    expect(markReadAck.ok).toBe(true);
    expect(await sarahReadPromise).toMatchObject({
      conversationId: CONV_ID,
      readerId: DAVID_ID,
      lastReadMessageId: sendAck.data.messageId,
    });

    // MatchCreatedEvent -> both receive matching.match_created
    const sarahMatchPromise = sarahSocket.waitForEvent<{
      matchId: string;
      conversationId: string;
      journeyId: string;
      partner: { userId: string; displayName: string };
    }>('matching.match_created');
    await eventBus.publish(
      new MatchCreatedEvent({
        matchId: MATCH_ID,
        userLowId: SARAH_ID,
        userHighId: DAVID_ID,
        effectiveMode: 'DATING',
        matchedAt: currentNow,
      }),
    );
    const sarahMatchEvt = await sarahMatchPromise;
    expect(sarahMatchEvt.conversationId).toBe(CONV_ID);
    expect(sarahMatchEvt.journeyId).toBe(JOURNEY_ID);
    expect(sarahMatchEvt.partner.userId).toBe(DAVID_ID);

    // R1 Test: JourneyPartnerAnsweredEvent & JourneyTierRevealedEvent & SummaryReadyEvent
    const davidPartnerAnsweredPromise = davidSocket.waitForEvent<Record<string, unknown>>(
      'journey.partner_answered',
    );
    await eventBus.publish(
      new JourneyPartnerAnsweredEvent({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        actorUserId: SARAH_ID,
        partnerUserId: DAVID_ID,
        actorAnsweredCount: 5,
        totalQuestions: 5,
        actorCompletedTier: true,
      }),
    );
    const partnerAnsweredFrame = await davidPartnerAnsweredPromise;
    expect(partnerAnsweredFrame).toEqual({
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      actorAnsweredCount: 5,
      totalQuestions: 5,
      actorCompletedTier: true,
      occurredAt: expect.any(String),
    });
    expect(partnerAnsweredFrame.selectedOptionKey).toBeUndefined();
    expect(partnerAnsweredFrame.selectedOptionLabel).toBeUndefined();
    expect(partnerAnsweredFrame.textResponse).toBeUndefined();
    expect(sarahSocket.receivedEvents.some((e) => e.event === 'journey.partner_answered')).toBe(
      false,
    );

    const sarahRevealedPromise =
      sarahSocket.waitForEvent<Record<string, unknown>>('journey.tier_revealed');
    const davidRevealedPromise =
      davidSocket.waitForEvent<Record<string, unknown>>('journey.tier_revealed');
    await eventBus.publish(
      new JourneyTierRevealedEvent({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        participantAId: SARAH_ID,
        participantBId: DAVID_ID,
        unlockedTierNumber: 2,
        journeyCompleted: false,
        revealedAt: currentNow,
      }),
    );
    const [sarahRev, davidRev] = await Promise.all([sarahRevealedPromise, davidRevealedPromise]);
    expect(sarahRev).toEqual({
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      unlockedTierNumber: 2,
      journeyCompleted: false,
      summaryStatus: 'PENDING',
      revealedAt: currentNow.toISOString(),
    });
    expect(davidRev.textResponse).toBeUndefined();
    expect(davidRev.partnerAnswer).toBeUndefined();

    const davidSummaryPromise =
      davidSocket.waitForEvent<Record<string, unknown>>('journey.summary_ready');
    await eventBus.publish(
      new SummaryReadyEvent({
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        participantAId: SARAH_ID,
        participantBId: DAVID_ID,
        summaryStatus: 'READY',
        readyAt: currentNow,
      }),
    );
    const summaryEvt = await davidSummaryPromise;
    expect(summaryEvt).toEqual({
      journeyId: JOURNEY_ID,
      tierNumber: 1,
      summaryStatus: 'READY',
      readyAt: currentNow.toISOString(),
    });
    expect(summaryEvt.summaryText).toBeUndefined();

    // Eviction on block: Sarah blocks David -> David evicted from conversation & journey, subsequent send_message returns USER_BLOCKED
    const davidStatusChangedPromise = davidSocket.waitForEvent<{
      journeyId: string;
      status: string;
    }>('journey.status_changed');

    prismaMock.blocks.push({
      id: '66666666-6666-4666-8666-666666666666',
      blockerUserId: SARAH_ID,
      blockedUserId: DAVID_ID,
      createdAt: currentNow,
    });
    prismaMock.matches.get(MATCH_ID)!.status = MatchStatus.BLOCKED;
    prismaMock.conversations.get(CONV_ID)!.isReadOnly = true;
    prismaMock.journeys.get(JOURNEY_ID)!.status = JourneyStatus.BLOCKED;

    await eventBus.publish(
      new AccountBlockedEvent({
        blockerUserId: SARAH_ID,
        blockedUserId: DAVID_ID,
        affectedMatchIds: [MATCH_ID],
        affectedJourneyIds: [JOURNEY_ID],
        affectedConversationIds: [CONV_ID],
      }),
    );

    const statusChangedEvt = await davidStatusChangedPromise;
    expect(statusChangedEvt.status).toBe('BLOCKED');

    // David tries sending message after block -> USER_BLOCKED
    const davidBlockedSendAck = await davidSocket.emitWithAck<{
      ok: boolean;
      errorCode?: string;
    }>('chat.send_message', {
      conversationId: CONV_ID,
      clientMessageId: '77777777-7777-4777-8777-777777777777',
      body: 'Message after block',
    });
    expect(davidBlockedSendAck).toMatchObject({ ok: false, errorCode: 'USER_BLOCKED' });

    // David tries joining conversation or journey after block -> USER_BLOCKED
    expect(
      await davidSocket.emitWithAck('chat.join_conversation', { conversationId: CONV_ID }),
    ).toMatchObject({ ok: false, errorCode: 'USER_BLOCKED' });
    expect(
      await davidSocket.emitWithAck('journey.subscribe', { journeyId: JOURNEY_ID }),
    ).toMatchObject({ ok: false, errorCode: 'USER_BLOCKED' });

    // HTTP access after block also returns 403 USER_BLOCKED
    const blockedHttp = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(DAVID_ID))
      .expect(403);
    expect(blockedHttp.body.errorCode).toBe('USER_BLOCKED');

    // AccountDeletedEvent -> revokes session & disconnects socket
    const davidRevokedPromise = davidSocket.waitForEvent<{ reason: string }>(
      'system.session_revoked',
    );
    await eventBus.publish(
      new AccountDeletedEvent({
        userId: DAVID_ID,
        affectedMatchIds: [MATCH_ID],
        affectedJourneyIds: [JOURNEY_ID],
        affectedConversationIds: [CONV_ID],
      }),
    );
    const revokedEvt = await davidRevokedPromise;
    expect(revokedEvt.reason).toBe('ACCOUNT_DELETED');
    await davidSocket.waitForDisconnect();
    expect(davidSocket.isDisconnected()).toBe(true);
  });

  it('supports AI companion endpoints (POST /ai-prompt and PATCH /ai-companion)', async () => {
    seedActivePair();

    // POST /ai-prompt generates an AI_COMPANION message using fallback without external key
    const aiRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/ai-prompt`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ promptKind: 'FUN_QUESTION' })
      .expect(201);

    expect(aiRes.body.senderType).toBe('AI_COMPANION');
    expect(aiRes.body.senderId).toBe('00000000-0000-0000-0000-000000000000');
    expect(typeof aiRes.body.body).toBe('string');
    expect(aiRes.body.body.length).toBeGreaterThan(5);

    // PATCH /ai-companion pauses auto-interventions of Oanyeh
    const pauseRes = await request(app.getHttpServer())
      .patch(`/api/v1/conversations/${CONV_ID}/ai-companion`)
      .set('Authorization', authHeader(DAVID_ID))
      .send({ enabled: false })
      .expect(200);
    expect(pauseRes.body.aiCompanionEnabled).toBe(false);

    // Explicit on-demand prompt still responds when invoked directly by participant
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/ai-prompt`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ promptKind: 'ICEBREAKER' })
      .expect(201);

    // Resume Oanyeh
    const resumeRes = await request(app.getHttpServer())
      .patch(`/api/v1/conversations/${CONV_ID}/ai-companion`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ enabled: true })
      .expect(200);
    expect(resumeRes.body.aiCompanionEnabled).toBe(true);
  });

  it('supports WhatsApp-style quote-reply over REST and WebSocket while blocking cross-conversation tags', async () => {
    seedActivePair();

    // Seed an original message from Sarah
    const origRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(SARAH_ID))
      .send({ body: 'On se prend un café samedi matin ?' })
      .expect(201);
    const origId = origRes.body.messageId as string;

    // David replies tagging Sarah's message via REST
    const replyRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(DAVID_ID))
      .send({
        body: 'Avec grand plaisir, vers 10h !',
        replyToMessageId: origId,
      })
      .expect(201);

    expect(replyRes.body.replyToMessageId).toBe(origId);
    expect(replyRes.body.replyTo).toMatchObject({
      messageId: origId,
      senderId: SARAH_ID,
      senderType: 'USER',
      body: 'On se prend un café samedi matin ?',
    });

    // History returns replyTo metadata cleanly
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(SARAH_ID))
      .expect(200);
    const taggedItem = listRes.body.items.find(
      (item: { messageId: string }) => item.messageId === replyRes.body.messageId,
    );
    expect(taggedItem.replyToMessageId).toBe(origId);
    expect(taggedItem.replyTo.body).toBe('On se prend un café samedi matin ?');

    // Cross-conversation or unknown messageId -> 404 NOT_FOUND
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${CONV_ID}/messages`)
      .set('Authorization', authHeader(DAVID_ID))
      .send({
        body: 'Cross conversation attack',
        replyToMessageId: '00000000-0000-4000-8000-000000000999',
      })
      .expect(404);

    // Connect both sockets and test WS chat.send_message with replyToMessageId
    const sarahSocket = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: makeToken(SARAH_ID) },
    });
    const davidSocket = await TestSocketIoClient.connect(baseUrl, {
      auth: { token: makeToken(DAVID_ID) },
    });
    openClients.push(sarahSocket, davidSocket);

    await Promise.all([
      sarahSocket.waitForEvent('system.connected'),
      davidSocket.waitForEvent('system.connected'),
    ]);

    expect(
      await sarahSocket.emitWithAck('chat.join_conversation', { conversationId: CONV_ID }),
    ).toMatchObject({ ok: true });
    expect(
      await davidSocket.emitWithAck('chat.join_conversation', { conversationId: CONV_ID }),
    ).toMatchObject({ ok: true });

    const davidReceivedPromise = davidSocket.waitForEvent<{
      messageId: string;
      replyToMessageId?: string | null;
      replyTo?: { messageId: string; body: string } | null;
    }>('chat.message_created');

    const wsAck = await sarahSocket.emitWithAck<{
      ok: boolean;
      data?: { replyToMessageId?: string | null; replyTo?: { messageId: string } | null };
    }>('chat.send_message', {
      conversationId: CONV_ID,
      clientMessageId: '88888888-8888-4888-8888-888888888888',
      body: 'Parfait pour 10h !',
      replyToMessageId: replyRes.body.messageId,
    });

    expect(wsAck.ok).toBe(true);
    expect(wsAck.data?.replyToMessageId).toBe(replyRes.body.messageId);
    expect(wsAck.data?.replyTo?.messageId).toBe(replyRes.body.messageId);

    const broadcasted = await davidReceivedPromise;
    expect(broadcasted.replyToMessageId).toBe(replyRes.body.messageId);
    expect(broadcasted.replyTo).toMatchObject({
      messageId: replyRes.body.messageId,
      body: 'Avec grand plaisir, vers 10h !',
    });
  });
});
