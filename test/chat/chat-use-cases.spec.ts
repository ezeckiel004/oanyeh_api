import { ListConversationsUseCase } from '../../src/modules/chat/application/use-cases/list-conversations.use-case';
import { ListMessagesUseCase } from '../../src/modules/chat/application/use-cases/list-messages.use-case';
import { MarkMessagesReadUseCase } from '../../src/modules/chat/application/use-cases/mark-messages-read.use-case';
import { SendMessageUseCase } from '../../src/modules/chat/application/use-cases/send-message.use-case';
import { AuthorizeConversationJoinUseCase } from '../../src/modules/chat/application/use-cases/authorize-conversation-join.use-case';
import { AuthorizeJourneySubscribeUseCase } from '../../src/modules/chat/application/use-cases/authorize-journey-subscribe.use-case';
import { VerifySocketUserStatusUseCase } from '../../src/modules/chat/application/use-cases/verify-socket-user-status.use-case';
import { HandleDomainRealtimeEventsUseCase } from '../../src/modules/chat/application/use-cases/handle-domain-realtime-events.use-case';
import {
  ChatRateLimitExceededError,
  InvalidClientMessageIdError,
  InvalidReplyToMessageIdError,
  MessageNotFoundError,
} from '../../src/modules/chat/domain/errors/chat.errors';
import { PostAiCompanionMessageUseCase } from '../../src/modules/chat/application/use-cases/post-ai-companion-message.use-case';
import { CursorPagination } from '../../src/modules/chat/domain/policies/cursor-pagination.policy';
import { IChatJourneyReader } from '../../src/modules/chat/domain/ports/chat-journey-reader.port';
import { IChatMatchContextReader } from '../../src/modules/chat/domain/ports/chat-match-context-reader.port';
import { IChatRateLimiter } from '../../src/modules/chat/domain/ports/chat-rate-limiter.port';
import { IChatRealtimePublisher } from '../../src/modules/chat/domain/ports/chat-realtime-publisher.port';
import { IChatUnitOfWork } from '../../src/modules/chat/domain/ports/chat-unit-of-work.port';
import { IChatUserStatusReader } from '../../src/modules/chat/domain/ports/chat-user-status-reader.port';
import { IConversationRepository } from '../../src/modules/chat/domain/ports/conversation.repository.port';
import { IMessageRepository } from '../../src/modules/chat/domain/ports/message.repository.port';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import {
  AccountBlockedEvent,
  AccountDeletedEvent,
  AccountStatusChangedEvent,
} from '../../src/shared/events/account.events';
import {
  ChatMessageCreatedEvent,
  ChatMessagesReadEvent,
} from '../../src/shared/events/chat.events';
import {
  JourneyPartnerAnsweredEvent,
  JourneyStatusChangedEvent,
  JourneyTierRevealedEvent,
} from '../../src/shared/events/journey.events';
import { MatchCreatedEvent, MatchUnmatchedEvent } from '../../src/shared/events/matching.events';
import { SummaryReadyEvent } from '../../src/shared/events/summary.events';

describe('Chat Application Use-Cases (unit)', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const CONV_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const MATCH_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const JOURNEY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const MSG_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const CLIENT_MSG_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const FIXED_NOW = new Date('2026-11-28T12:00:00.000Z');

  const clock: IClock = {
    now: () => new Date(FIXED_NOW.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };
  const idGenerator: IIdGenerator = {
    nextUuid: () => MSG_ID,
  };

  function createMocks() {
    const conversationRepo: jest.Mocked<IConversationRepository> = {
      findConversationsForUser: jest.fn(),
      findAccessContext: jest.fn(),
      updateLastMessageAt: jest.fn().mockResolvedValue(undefined),
    };
    const messageRepo: jest.Mocked<IMessageRepository> = {
      findPageByCursor: jest.fn(),
      findByIdInConversation: jest.fn(),
      create: jest.fn(),
      markAsReadUpTo: jest.fn(),
    };
    const unitOfWork: IChatUnitOfWork = {
      runInTransaction: jest.fn(async (work) =>
        work({
          conversations: conversationRepo,
          messages: messageRepo,
        }),
      ),
    };
    const rateLimiter: jest.Mocked<IChatRateLimiter> = {
      consumeSendMessageSlot: jest.fn().mockResolvedValue(true),
    };
    const eventBus: jest.Mocked<IDomainEventBus> = {
      publish: jest.fn().mockResolvedValue(undefined),
      publishAll: jest.fn().mockResolvedValue(undefined),
    };
    const realtimePublisher: jest.Mocked<IChatRealtimePublisher> = {
      emitMessageCreated: jest.fn(),
      emitMessagesRead: jest.fn(),
      emitTyping: jest.fn(),
      emitMatchCreated: jest.fn(),
      emitPartnerAnswered: jest.fn(),
      emitTierRevealed: jest.fn(),
      emitSummaryReady: jest.fn(),
      emitJourneyStatusChanged: jest.fn(),
      evictFromConversationRoom: jest.fn(),
      evictFromJourneyRoom: jest.fn(),
      revokeAndDisconnectUser: jest.fn(),
    };
    const journeyReader: jest.Mocked<IChatJourneyReader> = {
      findAccessContext: jest.fn(),
    };
    const userStatusReader: jest.Mocked<IChatUserStatusReader> = {
      getUserStatus: jest.fn(),
    };
    const matchContextReader: jest.Mocked<IChatMatchContextReader> = {
      findMatchRealtimeContext: jest.fn(),
      findConversationIdByMatchId: jest.fn(),
    };

    return {
      conversationRepo,
      messageRepo,
      unitOfWork,
      rateLimiter,
      eventBus,
      realtimePublisher,
      journeyReader,
      userStatusReader,
      matchContextReader,
    };
  }

  it('ListConversationsUseCase maps conversations, lastMessage, partner summary without lat/lng, and pagination', async () => {
    const mocks = createMocks();
    mocks.conversationRepo.findConversationsForUser.mockResolvedValue({
      items: [
        {
          conversation: {
            id: CONV_ID,
            matchId: MATCH_ID,
            participantAId: USER_A,
            participantBId: USER_B,
            isReadOnly: false,
            lastMessageAt: FIXED_NOW,
            createdAt: FIXED_NOW,
          },
          partnerProfile: {
            userId: USER_B,
            displayName: 'David',
            bio: 'Bio',
            city: 'Lyon',
            countryCode: 'FR',
            latitude: 45.764,
            longitude: 4.8357,
            avatarUrl: null,
            birthDate: new Date('1994-11-28T00:00:00.000Z'),
            relationshipMode: 'DATING',
            faithPreference: 'WITH_FAITH',
            intentions: ['SERIOUS_RELATIONSHIP'],
            values: ['HONESTY'],
            accountStatus: 'ACTIVE',
          },
          lastMessage: {
            id: MSG_ID,
            conversationId: CONV_ID,
            senderId: USER_B,
            body: 'Salut !',
            readAt: null,
            createdAt: FIXED_NOW,
          },
          unreadCount: 2,
        },
        {
          conversation: {
            id: 'a1111111-1111-4111-8111-111111111111',
            matchId: 'b1111111-1111-4111-8111-111111111111',
            participantAId: USER_A,
            participantBId: USER_B,
            isReadOnly: true,
            lastMessageAt: null,
            createdAt: FIXED_NOW,
          },
          partnerProfile: {
            userId: USER_B,
            displayName: 'David',
            bio: null,
            city: null,
            countryCode: 'FR',
            latitude: null,
            longitude: null,
            avatarUrl: null,
            birthDate: new Date('1994-11-28T00:00:00.000Z'),
            relationshipMode: 'DATING',
            faithPreference: 'WITHOUT_FAITH',
            intentions: ['SERIOUS_RELATIONSHIP'],
            values: ['HONESTY'],
            accountStatus: 'ACTIVE',
          },
          lastMessage: null,
          unreadCount: 0,
        },
      ],
      total: 2,
      callerCoordinates: { latitude: 48.8566, longitude: 2.3522 },
    });

    const useCase = new ListConversationsUseCase(mocks.conversationRepo, clock);
    const result = await useCase.execute({ userId: USER_A.toUpperCase(), page: 1, limit: 20 });

    expect(mocks.conversationRepo.findConversationsForUser).toHaveBeenCalledWith(USER_A, 1, 20);
    expect(result.pagination).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      conversationId: CONV_ID,
      unreadCount: 2,
      lastMessage: {
        messageId: MSG_ID,
        body: 'Salut !',
        readAt: null,
      },
      partner: {
        userId: USER_B,
        displayName: 'David',
        age: 32,
      },
    });
    expect(
      (result.items[0].partner as unknown as Record<string, unknown>).latitude,
    ).toBeUndefined();
    expect(result.items[0].partner.distanceKm).toBeGreaterThan(380);
    expect(result.items[1].lastMessage).toBeNull();
    expect(result.items[1].lastMessageAt).toBeNull();
  });

  it('ListMessagesUseCase decodes cursor, fetches limit+1, and returns MessageCursorResponse', async () => {
    const mocks = createMocks();
    mocks.conversationRepo.findAccessContext.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        isReadOnly: false,
        lastMessageAt: FIXED_NOW,
        createdAt: FIXED_NOW,
      },
      matchStatus: 'ACTIVE',
      isBlockedEitherWay: false,
      partnerAccountStatus: 'ACTIVE',
    });

    const m1 = {
      id: MSG_ID,
      conversationId: CONV_ID,
      senderId: USER_A,
      body: 'Msg 1',
      readAt: FIXED_NOW,
      createdAt: new Date('2026-11-28T12:02:00.000Z'),
    };
    const m2 = {
      id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
      conversationId: CONV_ID,
      senderId: USER_B,
      body: 'Msg 2',
      readAt: null,
      createdAt: new Date('2026-11-28T12:01:00.000Z'),
    };
    mocks.messageRepo.findPageByCursor.mockResolvedValue([m1, m2]);

    const cursor = CursorPagination.encode(new Date('2026-11-28T12:05:00.000Z'), USER_A);
    const useCase = new ListMessagesUseCase(mocks.conversationRepo, mocks.messageRepo);
    const result = await useCase.execute({
      userId: USER_A,
      conversationId: CONV_ID.toUpperCase(),
      cursor,
      limit: 1,
    });

    expect(mocks.messageRepo.findPageByCursor).toHaveBeenCalledWith(CONV_ID, 2, {
      createdAt: new Date('2026-11-28T12:05:00.000Z'),
      id: USER_A,
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].messageId).toBe(MSG_ID);
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).not.toBeNull();
  });

  it('SendMessageUseCase persists message, omits body from ChatMessageCreatedEvent (R7), and broadcasts WS', async () => {
    const mocks = createMocks();
    mocks.conversationRepo.findAccessContext.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        isReadOnly: false,
        lastMessageAt: null,
        createdAt: FIXED_NOW,
      },
      matchStatus: 'ACTIVE',
      isBlockedEitherWay: false,
      partnerAccountStatus: 'ACTIVE',
    });
    mocks.messageRepo.create.mockResolvedValue({
      id: MSG_ID,
      conversationId: CONV_ID,
      senderId: USER_A,
      body: 'Bonjour !',
      readAt: null,
      createdAt: FIXED_NOW,
    });

    const useCase = new SendMessageUseCase(
      mocks.conversationRepo,
      mocks.unitOfWork,
      mocks.rateLimiter,
      mocks.eventBus,
      mocks.realtimePublisher,
      clock,
      idGenerator,
    );

    const output = await useCase.execute({
      userId: USER_A.toUpperCase(),
      conversationId: CONV_ID.toUpperCase(),
      body: '  Bonjour !  ',
      clientMessageId: CLIENT_MSG_ID.toUpperCase(),
    });

    expect(output).toEqual({
      messageId: MSG_ID,
      conversationId: CONV_ID,
      senderId: USER_A,
      senderType: 'USER',
      replyToMessageId: null,
      replyTo: null,
      mediaType: 'TEXT',
      mediaUrl: null,
      mediaMimeType: null,
      mediaSizeBytes: null,
      mediaDurationMs: null,
      body: 'Bonjour !',
      readAt: null,
      createdAt: FIXED_NOW.toISOString(),
      clientMessageId: CLIENT_MSG_ID,
    });

    expect(mocks.conversationRepo.updateLastMessageAt).toHaveBeenCalledWith(CONV_ID, FIXED_NOW);
    expect(mocks.eventBus.publish).toHaveBeenCalledTimes(1);
    const publishedEvent = mocks.eventBus.publish.mock.calls[0][0] as ChatMessageCreatedEvent;
    expect((publishedEvent.payload as unknown as Record<string, unknown>).body).toBeUndefined();
    expect(publishedEvent.payload.recipientId).toBe(USER_B);

    expect(mocks.realtimePublisher.emitMessageCreated).toHaveBeenCalledWith(USER_B, {
      messageId: MSG_ID,
      conversationId: CONV_ID,
      clientMessageId: CLIENT_MSG_ID,
      senderId: USER_A,
      senderType: 'USER',
      replyToMessageId: null,
      replyTo: null,
      body: 'Bonjour !',
      createdAt: FIXED_NOW.toISOString(),
    });
  });

  it('SendMessageUseCase supports WhatsApp quote-reply, rejects invalid/foreign target, and notifies AI companion when replying to AI', async () => {
    const mocks = createMocks();
    mocks.conversationRepo.findAccessContext.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        isReadOnly: false,
        aiCompanionEnabled: true,
        lastMessageAt: null,
        createdAt: FIXED_NOW,
      },
      matchStatus: 'ACTIVE',
      isBlockedEitherWay: false,
      partnerAccountStatus: 'ACTIVE',
    });

    const quotedAiId = '99999999-9999-4999-8999-999999999999';
    mocks.messageRepo.findByIdInConversation.mockResolvedValue({
      id: quotedAiId,
      conversationId: CONV_ID,
      senderId: null,
      senderType: 'AI_COMPANION',
      body: 'Quel est votre meilleur souvenir ?',
      readAt: null,
      createdAt: new Date('2026-11-28T11:55:00.000Z'),
    });
    mocks.messageRepo.create.mockResolvedValue({
      id: MSG_ID,
      conversationId: CONV_ID,
      senderId: USER_A,
      senderType: 'USER',
      replyToMessageId: quotedAiId,
      replyTo: {
        id: quotedAiId,
        senderId: null,
        senderType: 'AI_COMPANION',
        body: 'Quel est votre meilleur souvenir ?',
        createdAt: new Date('2026-11-28T11:55:00.000Z'),
      },
      body: 'Notre voyage en Italie !',
      readAt: null,
      createdAt: FIXED_NOW,
    });

    const companionStub = {
      execute: jest.fn().mockResolvedValue(undefined),
      tryGentleNudge: jest.fn().mockResolvedValue(undefined),
    } as unknown as PostAiCompanionMessageUseCase;

    const useCase = new SendMessageUseCase(
      mocks.conversationRepo,
      mocks.unitOfWork,
      mocks.rateLimiter,
      mocks.eventBus,
      mocks.realtimePublisher,
      clock,
      idGenerator,
      companionStub,
    );

    const output = await useCase.execute({
      userId: USER_A,
      conversationId: CONV_ID,
      body: 'Notre voyage en Italie !',
      replyToMessageId: quotedAiId.toUpperCase(),
    });

    expect(output.replyToMessageId).toBe(quotedAiId);
    expect(output.replyTo).toEqual({
      messageId: quotedAiId,
      senderId: '00000000-0000-0000-0000-000000000000',
      senderType: 'AI_COMPANION',
      body: 'Quel est votre meilleur souvenir ?',
      createdAt: '2026-11-28T11:55:00.000Z',
    });

    await new Promise((resolve) => setImmediate(resolve));
    expect((companionStub.execute as jest.Mock).mock.calls).toHaveLength(1);
    expect((companionStub.execute as jest.Mock).mock.calls[0][0]).toMatchObject({
      conversationId: CONV_ID,
      promptKind: 'CUSTOM',
      requireEnabled: true,
      thinkingDelayMs: 1600,
    });

    // Explicit @Oanyeh tag invokes CUSTOM reply even when proactive mode is paused (requireEnabled: false)
    (companionStub.execute as jest.Mock).mockClear();
    mocks.conversationRepo.findAccessContext.mockResolvedValueOnce({
      conversation: {
        id: CONV_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        isReadOnly: false,
        aiCompanionEnabled: false,
        lastMessageAt: null,
        createdAt: FIXED_NOW,
      },
      matchStatus: 'ACTIVE',
      isBlockedEitherWay: false,
      partnerAccountStatus: 'ACTIVE',
    });
    mocks.messageRepo.create.mockResolvedValueOnce({
      id: MSG_ID,
      conversationId: CONV_ID,
      senderId: USER_A,
      senderType: 'USER',
      replyToMessageId: null,
      replyTo: null,
      body: '@Oanyeh donne-nous ton avis sur ce sujet !',
      readAt: null,
      createdAt: FIXED_NOW,
    });
    await useCase.execute({
      userId: USER_A,
      conversationId: CONV_ID,
      body: '@Oanyeh donne-nous ton avis sur ce sujet !',
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect((companionStub.execute as jest.Mock).mock.calls).toHaveLength(1);
    expect((companionStub.execute as jest.Mock).mock.calls[0][0]).toMatchObject({
      conversationId: CONV_ID,
      promptKind: 'CUSTOM',
      requireEnabled: false,
      thinkingDelayMs: 1600,
    });

    await expect(
      useCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        body: 'Bad id',
        replyToMessageId: 'not-a-uuid',
      }),
    ).rejects.toThrow(InvalidReplyToMessageIdError);

    mocks.messageRepo.findByIdInConversation.mockResolvedValueOnce(null);
    await expect(
      useCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        body: 'Foreign message',
        replyToMessageId: quotedAiId,
      }),
    ).rejects.toThrow(MessageNotFoundError);
  });

  it('SendMessageUseCase rejects invalid clientMessageId and enforces rate limits', async () => {
    const mocks = createMocks();
    mocks.conversationRepo.findAccessContext.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        isReadOnly: false,
        lastMessageAt: null,
        createdAt: FIXED_NOW,
      },
      matchStatus: 'ACTIVE',
      isBlockedEitherWay: false,
      partnerAccountStatus: 'ACTIVE',
    });

    const useCase = new SendMessageUseCase(
      mocks.conversationRepo,
      mocks.unitOfWork,
      mocks.rateLimiter,
      mocks.eventBus,
      mocks.realtimePublisher,
      clock,
      idGenerator,
    );

    await expect(
      useCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        body: 'Hello',
        clientMessageId: 123 as unknown as string,
      }),
    ).rejects.toThrow(InvalidClientMessageIdError);

    await expect(
      useCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        body: 'Hello',
        clientMessageId: '   ',
      }),
    ).rejects.toThrow(InvalidClientMessageIdError);

    mocks.rateLimiter.consumeSendMessageSlot.mockResolvedValueOnce(false);
    await expect(
      useCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        body: 'Hello',
      }),
    ).rejects.toThrow(ChatRateLimitExceededError);
  });

  it('MarkMessagesReadUseCase throws MessageNotFoundError when missing, otherwise marks read and emits events', async () => {
    const mocks = createMocks();
    mocks.conversationRepo.findAccessContext.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        isReadOnly: false,
        lastMessageAt: FIXED_NOW,
        createdAt: FIXED_NOW,
      },
      matchStatus: 'ACTIVE',
      isBlockedEitherWay: false,
      partnerAccountStatus: 'ACTIVE',
    });

    const useCase = new MarkMessagesReadUseCase(
      mocks.conversationRepo,
      mocks.messageRepo,
      mocks.eventBus,
      mocks.realtimePublisher,
      clock,
    );

    mocks.messageRepo.findByIdInConversation.mockResolvedValueOnce(null);
    await expect(
      useCase.execute({ userId: USER_A, conversationId: CONV_ID, lastReadMessageId: MSG_ID }),
    ).rejects.toThrow(MessageNotFoundError);

    mocks.messageRepo.findByIdInConversation.mockResolvedValueOnce({
      id: MSG_ID,
      conversationId: CONV_ID,
      senderId: USER_B,
      body: 'Hi',
      readAt: null,
      createdAt: FIXED_NOW,
    });
    mocks.messageRepo.markAsReadUpTo.mockResolvedValueOnce(1);

    const res = await useCase.execute({
      userId: USER_A.toUpperCase(),
      conversationId: CONV_ID.toUpperCase(),
      lastReadMessageId: MSG_ID.toUpperCase(),
    });

    expect(res).toEqual({
      conversationId: CONV_ID,
      readerId: USER_A,
      lastReadMessageId: MSG_ID,
      readAt: FIXED_NOW.toISOString(),
    });
    expect(mocks.eventBus.publish).toHaveBeenCalledWith(expect.any(ChatMessagesReadEvent));
    expect(mocks.realtimePublisher.emitMessagesRead).toHaveBeenCalledWith(res);
  });

  it('AuthorizeConversationJoinUseCase, AuthorizeJourneySubscribeUseCase, and VerifySocketUserStatusUseCase delegate properly', async () => {
    const mocks = createMocks();
    mocks.conversationRepo.findAccessContext.mockResolvedValue({
      conversation: {
        id: CONV_ID,
        matchId: MATCH_ID,
        participantAId: USER_A,
        participantBId: USER_B,
        isReadOnly: false,
        lastMessageAt: null,
        createdAt: FIXED_NOW,
      },
      matchStatus: 'ACTIVE',
      isBlockedEitherWay: false,
      partnerAccountStatus: 'ACTIVE',
    });
    mocks.journeyReader.findAccessContext.mockResolvedValue({
      journeyId: JOURNEY_ID,
      participantAId: USER_A,
      participantBId: USER_B,
      status: 'ACTIVE',
      isBlockedEitherWay: false,
    });
    mocks.userStatusReader.getUserStatus.mockResolvedValue('ACTIVE');

    await expect(
      new AuthorizeConversationJoinUseCase(mocks.conversationRepo).execute({
        userId: USER_A.toUpperCase(),
        conversationId: CONV_ID.toUpperCase(),
      }),
    ).resolves.toBeUndefined();

    await expect(
      new AuthorizeJourneySubscribeUseCase(mocks.journeyReader).execute({
        userId: USER_B.toUpperCase(),
        journeyId: JOURNEY_ID.toUpperCase(),
      }),
    ).resolves.toBeUndefined();

    await expect(
      new VerifySocketUserStatusUseCase(mocks.userStatusReader).execute(USER_A.toUpperCase()),
    ).resolves.toBe('ACTIVE');
  });

  describe('HandleDomainRealtimeEventsUseCase', () => {
    it('broadcasts MatchCreatedEvent to both participants and falls back gracefully when context is null', async () => {
      const mocks = createMocks();
      const handler = new HandleDomainRealtimeEventsUseCase(
        mocks.matchContextReader,
        mocks.realtimePublisher,
      );

      mocks.matchContextReader.findMatchRealtimeContext.mockResolvedValueOnce({
        matchId: MATCH_ID,
        conversationId: CONV_ID,
        journeyId: JOURNEY_ID,
        userLowId: USER_A,
        userHighId: USER_B,
        effectiveMode: 'DATING',
        matchedAt: FIXED_NOW,
        partnerLow: { userId: USER_A, displayName: 'Sarah', avatarUrl: null },
        partnerHigh: { userId: USER_B, displayName: 'David', avatarUrl: 'https://cdn/d.png' },
      });

      await handler.onMatchCreated(
        new MatchCreatedEvent({
          matchId: MATCH_ID,
          userLowId: USER_A,
          userHighId: USER_B,
          effectiveMode: 'DATING',
          matchedAt: FIXED_NOW,
        }),
      );

      expect(mocks.realtimePublisher.emitMatchCreated).toHaveBeenCalledWith(USER_A, {
        matchId: MATCH_ID,
        journeyId: JOURNEY_ID,
        conversationId: CONV_ID,
        mode: 'DATING',
        partner: { userId: USER_B, displayName: 'David', avatarUrl: 'https://cdn/d.png' },
        matchedAt: FIXED_NOW.toISOString(),
      });
      expect(mocks.realtimePublisher.emitMatchCreated).toHaveBeenCalledWith(USER_B, {
        matchId: MATCH_ID,
        journeyId: JOURNEY_ID,
        conversationId: CONV_ID,
        mode: 'DATING',
        partner: { userId: USER_A, displayName: 'Sarah', avatarUrl: null },
        matchedAt: FIXED_NOW.toISOString(),
      });

      mocks.matchContextReader.findMatchRealtimeContext.mockResolvedValueOnce(null);
      await handler.onMatchCreated(
        new MatchCreatedEvent({
          matchId: MATCH_ID,
          userLowId: USER_A,
          userHighId: USER_B,
          effectiveMode: 'FRIENDSHIP',
          matchedAt: FIXED_NOW,
        }),
      );
      expect(mocks.realtimePublisher.emitMatchCreated).toHaveBeenCalledWith(USER_A, {
        matchId: MATCH_ID,
        journeyId: null,
        conversationId: null,
        mode: 'FRIENDSHIP',
        partner: { userId: USER_B, displayName: 'Utilisateur', avatarUrl: null },
        matchedAt: FIXED_NOW.toISOString(),
      });
    });

    it('enforces strict R1 allow-list on JourneyPartnerAnsweredEvent, JourneyTierRevealedEvent, and SummaryReadyEvent', () => {
      const mocks = createMocks();
      const handler = new HandleDomainRealtimeEventsUseCase(
        mocks.matchContextReader,
        mocks.realtimePublisher,
      );

      const pollutedPayload = {
        journeyId: JOURNEY_ID,
        tierNumber: 1,
        actorUserId: USER_A,
        partnerUserId: USER_B,
        actorAnsweredCount: 3,
        totalQuestions: 5,
        actorCompletedTier: false,
        textResponse: 'SECRET_ANSWER_R1_LEAK',
        selectedOptionKey: 'SECRET_OPTION',
      };

      handler.onJourneyPartnerAnswered(
        new JourneyPartnerAnsweredEvent(pollutedPayload, undefined, FIXED_NOW),
      );

      expect(mocks.realtimePublisher.emitPartnerAnswered).toHaveBeenCalledTimes(1);
      const [targetPartner, emittedAnswered] =
        mocks.realtimePublisher.emitPartnerAnswered.mock.calls[0];
      expect(targetPartner).toBe(USER_B);
      expect(Object.keys(emittedAnswered).sort()).toEqual([
        'actorAnsweredCount',
        'actorCompletedTier',
        'journeyId',
        'occurredAt',
        'tierNumber',
        'totalQuestions',
      ]);

      handler.onJourneyTierRevealed(
        new JourneyTierRevealedEvent({
          journeyId: JOURNEY_ID,
          tierNumber: 1,
          participantAId: USER_A,
          participantBId: USER_B,
          unlockedTierNumber: 2,
          journeyCompleted: false,
          revealedAt: FIXED_NOW,
        }),
      );
      expect(mocks.realtimePublisher.emitTierRevealed).toHaveBeenCalledWith(
        JOURNEY_ID,
        USER_A,
        USER_B,
        {
          journeyId: JOURNEY_ID,
          tierNumber: 1,
          unlockedTierNumber: 2,
          journeyCompleted: false,
          summaryStatus: 'PENDING',
          revealedAt: FIXED_NOW.toISOString(),
        },
      );

      handler.onSummaryReady(
        new SummaryReadyEvent({
          journeyId: JOURNEY_ID,
          tierNumber: 1,
          participantAId: USER_A,
          participantBId: USER_B,
          summaryStatus: 'READY',
          readyAt: FIXED_NOW,
        }),
      );
      expect(mocks.realtimePublisher.emitSummaryReady).toHaveBeenCalledWith(
        JOURNEY_ID,
        USER_A,
        USER_B,
        {
          journeyId: JOURNEY_ID,
          tierNumber: 1,
          summaryStatus: 'READY',
          readyAt: FIXED_NOW.toISOString(),
        },
      );
    });

    it('handles eviction on JourneyStatusChangedEvent, MatchUnmatchedEvent, AccountBlockedEvent, AccountDeletedEvent, and AccountStatusChangedEvent', async () => {
      const mocks = createMocks();
      const handler = new HandleDomainRealtimeEventsUseCase(
        mocks.matchContextReader,
        mocks.realtimePublisher,
      );

      handler.onJourneyStatusChanged(
        new JourneyStatusChangedEvent({
          journeyId: JOURNEY_ID,
          participantAId: USER_A,
          participantBId: USER_B,
          status: 'COMPLETED',
          changedAt: FIXED_NOW,
        }),
      );
      expect(mocks.realtimePublisher.evictFromJourneyRoom).not.toHaveBeenCalled();

      handler.onJourneyStatusChanged(
        new JourneyStatusChangedEvent({
          journeyId: JOURNEY_ID,
          participantAId: USER_A,
          participantBId: USER_B,
          status: 'UNMATCHED',
          changedAt: FIXED_NOW,
        }),
      );
      expect(mocks.realtimePublisher.evictFromJourneyRoom).toHaveBeenCalledWith(JOURNEY_ID);

      mocks.matchContextReader.findConversationIdByMatchId.mockResolvedValueOnce(CONV_ID);
      await handler.onMatchUnmatched(
        new MatchUnmatchedEvent({
          matchId: MATCH_ID,
          userLowId: USER_A,
          userHighId: USER_B,
          closedById: USER_A,
          closedAt: FIXED_NOW,
        }),
      );
      expect(mocks.realtimePublisher.evictFromConversationRoom).toHaveBeenCalledWith(CONV_ID);

      handler.onAccountBlocked(
        new AccountBlockedEvent(
          {
            blockerUserId: USER_A,
            blockedUserId: USER_B,
            affectedMatchIds: [MATCH_ID],
            affectedJourneyIds: [JOURNEY_ID],
            affectedConversationIds: [CONV_ID],
          },
          undefined,
          FIXED_NOW,
        ),
      );
      expect(mocks.realtimePublisher.emitJourneyStatusChanged).toHaveBeenCalledWith(
        JOURNEY_ID,
        USER_A,
        USER_B,
        { journeyId: JOURNEY_ID, status: 'BLOCKED', changedAt: FIXED_NOW.toISOString() },
      );
      expect(mocks.realtimePublisher.evictFromJourneyRoom).toHaveBeenCalledWith(JOURNEY_ID);
      expect(mocks.realtimePublisher.evictFromConversationRoom).toHaveBeenCalledWith(CONV_ID);

      handler.onAccountDeleted(
        new AccountDeletedEvent(
          {
            userId: USER_A,
            affectedMatchIds: [MATCH_ID],
            affectedJourneyIds: [JOURNEY_ID],
            affectedConversationIds: [CONV_ID],
          },
          undefined,
          FIXED_NOW,
        ),
      );
      expect(mocks.realtimePublisher.revokeAndDisconnectUser).toHaveBeenCalledWith(USER_A, {
        reason: 'ACCOUNT_DELETED',
        revokedAt: FIXED_NOW.toISOString(),
      });

      handler.onAccountStatusChanged(
        new AccountStatusChangedEvent({ userId: USER_B, status: 'ACTIVE' }, undefined, FIXED_NOW),
      );
      handler.onAccountStatusChanged(
        new AccountStatusChangedEvent(
          { userId: USER_B, status: 'SUSPENDED' },
          undefined,
          FIXED_NOW,
        ),
      );
      handler.onAccountStatusChanged(
        new AccountStatusChangedEvent({ userId: USER_B, status: 'BANNED' }, undefined, FIXED_NOW),
      );
      handler.onAccountStatusChanged(
        new AccountStatusChangedEvent({ userId: USER_B, status: 'DELETED' }, undefined, FIXED_NOW),
      );
      expect(mocks.realtimePublisher.revokeAndDisconnectUser).toHaveBeenCalledTimes(4);
    });
  });
});
