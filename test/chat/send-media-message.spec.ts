import { MatchMode, MatchStatus } from '@prisma/client';
import { ListConversationsUseCase } from '../../src/modules/chat/application/use-cases/list-conversations.use-case';
import { ListMessagesUseCase } from '../../src/modules/chat/application/use-cases/list-messages.use-case';
import { SendMediaMessageUseCase } from '../../src/modules/chat/application/use-cases/send-media-message.use-case';
import {
  ChatRateLimitExceededError,
  ConversationReadOnlyError,
  InvalidClientMessageIdError,
  InvalidMediaUploadError,
  InvalidReplyToMessageIdError,
  MediaStorageNotConfiguredError,
  MessageNotFoundError,
} from '../../src/modules/chat/domain/errors/chat.errors';
import { IChatMediaStoragePort } from '../../src/modules/chat/domain/ports/chat-media-storage.port';
import { IChatRateLimiter } from '../../src/modules/chat/domain/ports/chat-rate-limiter.port';
import { IChatRealtimePublisher } from '../../src/modules/chat/domain/ports/chat-realtime-publisher.port';
import { IChatUnitOfWork } from '../../src/modules/chat/domain/ports/chat-unit-of-work.port';
import { IConversationRepository } from '../../src/modules/chat/domain/ports/conversation.repository.port';
import { IMessageRepository } from '../../src/modules/chat/domain/ports/message.repository.port';
import { PrismaChatUnitOfWork } from '../../src/modules/chat/infrastructure/prisma/prisma-chat-unit-of-work';
import { PrismaConversationRepository } from '../../src/modules/chat/infrastructure/prisma/prisma-conversation.repository';
import { PrismaMessageRepository } from '../../src/modules/chat/infrastructure/prisma/prisma-message.repository';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { ChatMessageCreatedEvent } from '../../src/shared/events/chat.events';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { InMemoryChatPrismaMock } from './in-memory-chat-prisma';

describe('Chat Media Upload & Unread Exclusion (unit)', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const CONV_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const MATCH_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const MSG_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const CLIENT_MSG_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const FIXED_NOW = new Date('2026-12-14T16:00:00.000Z');

  const clock: IClock = {
    now: () => new Date(FIXED_NOW.getTime()),
    todayUtcDateString: () => '2026-12-14',
  };

  let nextId = MSG_ID;
  const idGenerator: IIdGenerator = {
    nextUuid: () => nextId,
  };

  function createHarness() {
    const prismaMock = new InMemoryChatPrismaMock();
    prismaMock.seedUser(USER_A, { displayName: 'Sarah' });
    prismaMock.seedUser(USER_B, { displayName: 'David' });
    prismaMock.matches.set(MATCH_ID, {
      id: MATCH_ID,
      userLowId: USER_A,
      userHighId: USER_B,
      effectiveMode: MatchMode.DATING,
      status: MatchStatus.ACTIVE,
      matchedAt: FIXED_NOW,
    });
    prismaMock.conversations.set(CONV_ID, {
      id: CONV_ID,
      matchId: MATCH_ID,
      participantAId: USER_A,
      participantBId: USER_B,
      isReadOnly: false,
      aiCompanionEnabled: true,
      lastMessageAt: null,
      createdAt: FIXED_NOW,
    });

    const asPrisma = prismaMock as unknown as PrismaService;
    const conversationRepo: IConversationRepository = new PrismaConversationRepository(asPrisma);
    const messageRepo: IMessageRepository = new PrismaMessageRepository(asPrisma);
    const unitOfWork: IChatUnitOfWork = new PrismaChatUnitOfWork(asPrisma);

    const rateLimiter: jest.Mocked<IChatRateLimiter> = {
      consumeSendMessageSlot: jest.fn().mockResolvedValue(true),
    };
    const mediaStorage: jest.Mocked<IChatMediaStoragePort> = {
      isConfigured: jest.fn().mockReturnValue(true),
      uploadObject: jest.fn().mockResolvedValue(undefined),
      resolveReadUrl: jest.fn(async (key: string) => `https://cdn.oanyeh.test/${key}`),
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

    const sendMediaUseCase = new SendMediaMessageUseCase(
      conversationRepo,
      unitOfWork,
      rateLimiter,
      mediaStorage,
      eventBus,
      realtimePublisher,
      clock,
      idGenerator,
    );

    return {
      prismaMock,
      conversationRepo,
      messageRepo,
      rateLimiter,
      mediaStorage,
      eventBus,
      realtimePublisher,
      sendMediaUseCase,
    };
  }

  beforeEach(() => {
    nextId = MSG_ID;
  });

  it('uploads IMAGE to R2, persists media metadata, emits event + WS payload, and resolves URL in listings', async () => {
    const h = createHarness();
    const imgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

    const out = await h.sendMediaUseCase.execute({
      userId: USER_A.toUpperCase(),
      conversationId: CONV_ID.toUpperCase(),
      mediaType: 'IMAGE',
      fileBuffer: imgBuf,
      mimeType: 'image/jpeg',
      sizeBytes: imgBuf.length,
      caption: '  Coucou depuis Paris !  ',
      clientMessageId: CLIENT_MSG_ID.toUpperCase(),
    });

    const expectedKey = `chat/${CONV_ID}/${MSG_ID}.jpg`;
    expect(h.mediaStorage.uploadObject).toHaveBeenCalledWith({
      key: expectedKey,
      body: imgBuf,
      contentType: 'image/jpeg',
    });

    expect(out).toEqual({
      messageId: MSG_ID,
      conversationId: CONV_ID,
      senderId: USER_A,
      senderType: 'USER',
      replyToMessageId: null,
      replyTo: null,
      mediaType: 'IMAGE',
      mediaUrl: `https://cdn.oanyeh.test/${expectedKey}`,
      mediaMimeType: 'image/jpeg',
      mediaSizeBytes: imgBuf.length,
      mediaDurationMs: null,
      body: 'Coucou depuis Paris !',
      readAt: null,
      createdAt: FIXED_NOW.toISOString(),
      clientMessageId: CLIENT_MSG_ID,
    });

    expect(h.eventBus.publish).toHaveBeenCalledTimes(1);
    expect(h.eventBus.publish.mock.calls[0][0]).toBeInstanceOf(ChatMessageCreatedEvent);
    expect(h.realtimePublisher.emitMessageCreated).toHaveBeenCalledWith(USER_B, {
      messageId: MSG_ID,
      conversationId: CONV_ID,
      clientMessageId: CLIENT_MSG_ID,
      senderId: USER_A,
      senderType: 'USER',
      replyToMessageId: null,
      replyTo: null,
      mediaType: 'IMAGE',
      mediaUrl: `https://cdn.oanyeh.test/${expectedKey}`,
      mediaMimeType: 'image/jpeg',
      mediaSizeBytes: imgBuf.length,
      mediaDurationMs: null,
      body: 'Coucou depuis Paris !',
      createdAt: FIXED_NOW.toISOString(),
    });

    // Listing messages & conversations resolves mediaUrl via mediaStorage
    const listMessages = new ListMessagesUseCase(h.conversationRepo, h.messageRepo, h.mediaStorage);
    const msgPage = await listMessages.execute({ userId: USER_B, conversationId: CONV_ID });
    expect(msgPage.items).toHaveLength(1);
    expect(msgPage.items[0].mediaUrl).toBe(`https://cdn.oanyeh.test/${expectedKey}`);

    const listConvs = new ListConversationsUseCase(h.conversationRepo, clock, h.mediaStorage);
    const convPage = await listConvs.execute({ userId: USER_B });
    expect(convPage.items[0].lastMessage?.mediaUrl).toBe(`https://cdn.oanyeh.test/${expectedKey}`);
  });

  it('uploads AUDIO with octet-stream fallback and durationMs, and VIDEO with default labels', async () => {
    const h = createHarness();
    const audioBuf = Buffer.from('fake-m4a-bytes');

    const audioOut = await h.sendMediaUseCase.execute({
      userId: USER_A,
      conversationId: CONV_ID,
      mediaType: 'AUDIO',
      fileBuffer: audioBuf,
      mimeType: 'application/octet-stream',
      originalName: 'voice_note.m4a',
      sizeBytes: audioBuf.length,
      durationMs: 14250,
    });

    expect(h.mediaStorage.uploadObject).toHaveBeenLastCalledWith({
      key: `chat/${CONV_ID}/${MSG_ID}.m4a`,
      body: audioBuf,
      contentType: 'audio/mp4',
    });
    expect(audioOut.mediaType).toBe('AUDIO');
    expect(audioOut.mediaMimeType).toBe('audio/mp4');
    expect(audioOut.mediaDurationMs).toBe(14250);
    expect(audioOut.body).toBe('🎤 Message vocal');

    nextId = 'dddddddd-dddd-4ddd-8ddd-dddddddddd02';
    const videoBuf = Buffer.from('fake-mov-bytes');
    const videoOut = await h.sendMediaUseCase.execute({
      userId: USER_B,
      conversationId: CONV_ID,
      mediaType: 'VIDEO',
      fileBuffer: videoBuf,
      mimeType: 'video/quicktime',
      sizeBytes: videoBuf.length,
      durationMs: 6000,
      replyToMessageId: MSG_ID,
    });

    expect(h.mediaStorage.uploadObject).toHaveBeenLastCalledWith({
      key: `chat/${CONV_ID}/dddddddd-dddd-4ddd-8ddd-dddddddddd02.mov`,
      body: videoBuf,
      contentType: 'video/quicktime',
    });
    expect(videoOut.mediaType).toBe('VIDEO');
    expect(videoOut.body).toBe('🎬 Vidéo');
    expect(videoOut.replyToMessageId).toBe(MSG_ID);
    expect(videoOut.replyTo?.body).toBe('🎤 Message vocal');
  });

  it('rejects validation errors (empty buffer, size limits, MIME mismatch, invalid duration/caption/ids)', async () => {
    const h = createHarness();
    const validBuf = Buffer.from('abc');

    // Empty buffer
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: Buffer.alloc(0),
        mimeType: 'image/png',
        sizeBytes: 0,
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // IMAGE > 10 MB
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: 10 * 1024 * 1024 + 1,
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // AUDIO > 15 MB
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'AUDIO',
        fileBuffer: validBuf,
        mimeType: 'audio/mpeg',
        sizeBytes: 15 * 1024 * 1024 + 1,
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // VIDEO > 35 MB
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'VIDEO',
        fileBuffer: validBuf,
        mimeType: 'video/mp4',
        sizeBytes: 35 * 1024 * 1024 + 1,
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // Mismatched MIME
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'audio/mpeg',
        sizeBytes: validBuf.length,
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // Disallowed MIME
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'VIDEO',
        fileBuffer: validBuf,
        mimeType: 'application/pdf',
        sizeBytes: validBuf.length,
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // Invalid mediaType
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'TEXT' as unknown as 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: validBuf.length,
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // Negative duration
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'AUDIO',
        fileBuffer: validBuf,
        mimeType: 'audio/mp4',
        sizeBytes: validBuf.length,
        durationMs: -50,
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // Caption > 2000 chars
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: validBuf.length,
        caption: 'a'.repeat(2001),
      }),
    ).rejects.toThrow(InvalidMediaUploadError);

    // Invalid clientMessageId & replyToMessageId
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: validBuf.length,
        clientMessageId: '   ',
      }),
    ).rejects.toThrow(InvalidClientMessageIdError);

    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: validBuf.length,
        replyToMessageId: 'bad-uuid',
      }),
    ).rejects.toThrow(InvalidReplyToMessageIdError);

    // Missing replyTo target
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: validBuf.length,
        replyToMessageId: '99999999-9999-4999-8999-999999999999',
      }),
    ).rejects.toThrow(MessageNotFoundError);
  });

  it('rejects when R2 is unconfigured, conversation is read-only, or rate limit is exceeded', async () => {
    const h = createHarness();
    const validBuf = Buffer.from('abc');

    h.mediaStorage.isConfigured.mockReturnValueOnce(false);
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: validBuf.length,
      }),
    ).rejects.toThrow(MediaStorageNotConfiguredError);

    h.rateLimiter.consumeSendMessageSlot.mockResolvedValueOnce(false);
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: validBuf.length,
      }),
    ).rejects.toThrow(ChatRateLimitExceededError);

    h.prismaMock.conversations.get(CONV_ID)!.isReadOnly = true;
    await expect(
      h.sendMediaUseCase.execute({
        userId: USER_A,
        conversationId: CONV_ID,
        mediaType: 'IMAGE',
        fileBuffer: validBuf,
        mimeType: 'image/png',
        sizeBytes: validBuf.length,
      }),
    ).rejects.toThrow(ConversationReadOnlyError);
  });

  it('excludes AI_COMPANION messages and caller own messages from unreadCount', async () => {
    const h = createHarness();

    // Seed:
    // 1. AI_COMPANION unread message (senderId: null, senderType: 'AI_COMPANION') -> NOT counted
    // 2. Caller USER_A own unread message -> NOT counted
    // 3. Partner USER_B read message -> NOT counted
    // 4. Partner USER_B unread message -> COUNTED (unreadCount = 1)
    h.prismaMock.messages.set('m-ai', {
      id: 'm-ai',
      conversationId: CONV_ID,
      senderId: null,
      senderType: 'AI_COMPANION',
      body: 'Bienvenue à vous deux !',
      readAt: null,
      createdAt: new Date('2026-12-14T15:00:00.000Z'),
    });
    h.prismaMock.messages.set('m-self', {
      id: 'm-self',
      conversationId: CONV_ID,
      senderId: USER_A,
      senderType: 'USER',
      body: 'Mon propre message',
      readAt: null,
      createdAt: new Date('2026-12-14T15:01:00.000Z'),
    });
    h.prismaMock.messages.set('m-partner-read', {
      id: 'm-partner-read',
      conversationId: CONV_ID,
      senderId: USER_B,
      senderType: 'USER',
      body: 'Déjà lu',
      readAt: new Date('2026-12-14T15:02:00.000Z'),
      createdAt: new Date('2026-12-14T15:02:00.000Z'),
    });
    h.prismaMock.messages.set('m-partner-unread', {
      id: 'm-partner-unread',
      conversationId: CONV_ID,
      senderId: USER_B,
      senderType: 'USER',
      body: 'Pas encore lu',
      readAt: null,
      createdAt: new Date('2026-12-14T15:03:00.000Z'),
    });

    const listConvs = new ListConversationsUseCase(h.conversationRepo, clock, h.mediaStorage);
    const res = await listConvs.execute({ userId: USER_A });

    expect(res.items).toHaveLength(1);
    expect(res.items[0].unreadCount).toBe(1);
  });
});
