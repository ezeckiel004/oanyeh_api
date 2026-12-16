import { HandlePushDomainEventsUseCase } from '../../src/modules/notifications/application/use-cases/handle-push-domain-events.use-case';
import { RegisterDevicePushTokenUseCase } from '../../src/modules/notifications/application/use-cases/register-device-push-token.use-case';
import { UnregisterDevicePushTokenUseCase } from '../../src/modules/notifications/application/use-cases/unregister-device-push-token.use-case';
import { InvalidDevicePushTokenError } from '../../src/modules/notifications/domain/errors/notifications.errors';
import { IDevicePushTokenRepository } from '../../src/modules/notifications/domain/ports/device-push-token.repository.port';
import { INotificationContextReader } from '../../src/modules/notifications/domain/ports/notification-context-reader.port';
import { IPushSenderPort } from '../../src/modules/notifications/domain/ports/push-sender.port';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';

describe('Notifications Module Use-Cases (unit)', () => {
  const ALICE = '11111111-1111-4111-8111-111111111111';
  const BOB = '22222222-2222-4222-8222-222222222222';
  const CONV_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const JOURNEY_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const MATCH_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const TOKEN_ALICE = 'fcm-token-alice-1234567890-abcdef';
  const TOKEN_BOB = 'fcm-token-bob-1234567890-abcdef';
  const FIXED_NOW = new Date('2026-12-10T18:00:00.000Z');

  const clock: IClock = {
    now: () => new Date(FIXED_NOW.getTime()),
    todayUtcDateString: () => '2026-12-10',
  };

  const idGenerator: IIdGenerator = {
    nextUuid: () => '99999999-9999-4999-8999-999999999999',
  };

  function createMocks() {
    const tokenRepo: jest.Mocked<IDevicePushTokenRepository> = {
      upsertToken: jest.fn(),
      deleteTokenForUser: jest.fn().mockResolvedValue(undefined),
      deleteAllForUser: jest.fn().mockResolvedValue(undefined),
      deleteTokens: jest.fn().mockResolvedValue(undefined),
      findTokensByUserIds: jest.fn().mockResolvedValue(new Map()),
    };
    const contextReader: jest.Mocked<INotificationContextReader> = {
      findDisplayNamesByUserIds: jest.fn().mockResolvedValue(
        new Map<string, string>([
          [ALICE, 'Alice'],
          [BOB, 'Bob'],
        ]),
      ),
      findActiveUserIds: jest.fn().mockResolvedValue(new Set<string>([ALICE, BOB])),
      areUsersBlocked: jest.fn().mockResolvedValue(false),
      findChatMessageNotificationContext: jest.fn().mockResolvedValue({
        senderDisplayName: 'Alice',
        senderAvatarUrl:
          'https://oanyeh-api.onrender.com/api/v1/profile/avatar/11111111-1111-4111-8111-111111111111/signed?viewer=22222222-2222-4222-8222-222222222222&exp=2000000000&sig=abcd',
        messagePreview: 'Coucou ! On se parle ce soir ?',
      }),
    };
    const pushSender: jest.Mocked<IPushSenderPort> = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendToTokens: jest.fn().mockResolvedValue({ sentCount: 1, invalidTokens: [] }),
    };

    return { tokenRepo, contextReader, pushSender };
  }

  it('registers and unregisters FCM tokens with strict format validation', async () => {
    const { tokenRepo } = createMocks();
    tokenRepo.upsertToken.mockResolvedValue({
      id: '99999999-9999-4999-8999-999999999999',
      userId: ALICE,
      token: TOKEN_ALICE,
      platform: 'ANDROID',
      lastSeenAt: FIXED_NOW,
      createdAt: FIXED_NOW,
      updatedAt: FIXED_NOW,
    });

    const registerUseCase = new RegisterDevicePushTokenUseCase(tokenRepo, clock, idGenerator);
    const unregisterUseCase = new UnregisterDevicePushTokenUseCase(tokenRepo);

    const res = await registerUseCase.execute({
      userId: ALICE.toUpperCase(),
      token: `  ${TOKEN_ALICE}  `,
      platform: 'ANDROID',
    });
    expect(res).toEqual({ registered: true, platform: 'ANDROID' });
    expect(tokenRepo.upsertToken).toHaveBeenCalledWith({
      id: '99999999-9999-4999-8999-999999999999',
      userId: ALICE,
      token: TOKEN_ALICE,
      platform: 'ANDROID',
      now: FIXED_NOW,
    });

    await expect(
      registerUseCase.execute({
        userId: ALICE,
        token: 'short-bad-token',
        platform: 'ANDROID',
      }),
    ).rejects.toThrow(InvalidDevicePushTokenError);

    await unregisterUseCase.execute({
      userId: ALICE.toUpperCase(),
      token: `  ${TOKEN_ALICE}  `,
    });
    expect(tokenRepo.deleteTokenForUser).toHaveBeenCalledWith(ALICE, TOKEN_ALICE);
  });

  it('dispatches discreet push notifications respecting R1 & R7 across match, chat, journey, summary, and prunes invalid tokens', async () => {
    const { tokenRepo, contextReader, pushSender } = createMocks();
    tokenRepo.findTokensByUserIds.mockImplementation(async (userIds) => {
      const map = new Map<string, string[]>();
      if (userIds.includes(ALICE)) map.set(ALICE, [TOKEN_ALICE]);
      if (userIds.includes(BOB)) map.set(BOB, [TOKEN_BOB]);
      return map;
    });

    const handler = new HandlePushDomainEventsUseCase(tokenRepo, contextReader, pushSender);

    // 1. Mutual match pushes to both users
    await handler.onMatchCreated({
      matchId: MATCH_ID,
      userLowId: ALICE,
      userHighId: BOB,
      effectiveMode: 'DATING',
      matchedAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenCalledTimes(2);
    expect(pushSender.sendToTokens).toHaveBeenCalledWith(
      [TOKEN_ALICE],
      expect.objectContaining({
        title: 'Nouveau match mutuel !',
        data: expect.objectContaining({ type: 'MATCH_CREATED', route: '/matches' }),
      }),
    );

    // 2. Chat message pushes WhatsApp-style to recipient (sender name title, message preview, signed avatar URL, tag)
    pushSender.sendToTokens.mockClear();
    await handler.onChatMessageCreated({
      messageId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenCalledTimes(1);
    expect(pushSender.sendToTokens).toHaveBeenCalledWith([TOKEN_BOB], {
      title: 'Alice',
      body: 'Coucou ! On se parle ce soir ?',
      imageUrl:
        'https://oanyeh-api.onrender.com/api/v1/profile/avatar/11111111-1111-4111-8111-111111111111/signed?viewer=22222222-2222-4222-8222-222222222222&exp=2000000000&sig=abcd',
      tag: `chat:${CONV_ID}`,
      channelId: 'oanyeh_general',
      data: {
        type: 'CHAT_MESSAGE',
        route: `/conversations/${CONV_ID}`,
        conversationId: CONV_ID,
        senderId: ALICE,
        senderName: 'Alice',
        senderAvatarUrl:
          'https://oanyeh-api.onrender.com/api/v1/profile/avatar/11111111-1111-4111-8111-111111111111/signed?viewer=22222222-2222-4222-8222-222222222222&exp=2000000000&sig=abcd',
      },
    });

    // Long chat message preview is cleanly truncated to 160 chars with ellipsis
    pushSender.sendToTokens.mockClear();
    (contextReader.findChatMessageNotificationContext as jest.Mock).mockResolvedValueOnce({
      senderDisplayName: 'Alice',
      senderAvatarUrl: null,
      messagePreview: `Salut\n  ${'a'.repeat(200)}`,
    });
    await handler.onChatMessageCreated({
      messageId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    const longCall = pushSender.sendToTokens.mock.calls[0][1];
    expect(longCall.title).toBe('Alice');
    expect(longCall.body.length).toBeLessThanOrEqual(160);
    expect(longCall.body.endsWith('…')).toBe(true);
    expect(longCall.imageUrl).toBeUndefined();

    // 3. Intermediate question answer does NOT spam partner; tier completion DOES notify partner (R1)
    pushSender.sendToTokens.mockClear();
    await handler.onJourneyPartnerAnswered({
      journeyId: JOURNEY_ID,
      tierNumber: 2,
      actorUserId: ALICE,
      partnerUserId: BOB,
      actorAnsweredCount: 4,
      totalQuestions: 10,
      actorCompletedTier: false,
    });
    expect(pushSender.sendToTokens).not.toHaveBeenCalled();

    await handler.onJourneyPartnerAnswered({
      journeyId: JOURNEY_ID,
      tierNumber: 2,
      actorUserId: ALICE,
      partnerUserId: BOB,
      actorAnsweredCount: 10,
      totalQuestions: 10,
      actorCompletedTier: true,
    });
    expect(pushSender.sendToTokens).toHaveBeenCalledWith(
      [TOKEN_BOB],
      expect.objectContaining({
        title: 'Palier 2 · À votre tour',
        data: expect.objectContaining({
          route: `/journeys/${JOURNEY_ID}/tiers/2`,
        }),
      }),
    );

    // 4. Tier revealed & summary ready prune dead FCM tokens
    pushSender.sendToTokens.mockResolvedValueOnce({
      sentCount: 1,
      invalidTokens: [TOKEN_BOB],
    });
    await handler.onJourneyTierRevealed({
      journeyId: JOURNEY_ID,
      tierNumber: 2,
      participantAId: ALICE,
      participantBId: BOB,
      unlockedTierNumber: 3,
      journeyCompleted: false,
      revealedAt: FIXED_NOW,
    });
    expect(tokenRepo.deleteTokens).toHaveBeenCalledWith([TOKEN_BOB]);

    pushSender.sendToTokens.mockClear();
    await handler.onSummaryReady({
      journeyId: JOURNEY_ID,
      tierNumber: 2,
      participantAId: ALICE,
      participantBId: BOB,
      summaryStatus: 'READY',
      readyAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenCalledWith(
      expect.arrayContaining([TOKEN_ALICE, TOKEN_BOB]),
      expect.objectContaining({
        title: 'Synthèse du palier 2 prête',
        data: expect.objectContaining({
          route: `/journeys/${JOURNEY_ID}/tiers/2/revelation`,
        }),
      }),
    );

    // 5. Blocked users receive zero push notifications
    pushSender.sendToTokens.mockClear();
    contextReader.areUsersBlocked.mockResolvedValueOnce(true);
    await handler.onChatMessageCreated({
      messageId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).not.toHaveBeenCalled();

    // 6. Account deletion purges tokens
    await handler.onAccountDeleted({
      userId: ALICE,
      affectedMatchIds: [],
      affectedJourneyIds: [],
      affectedConversationIds: [],
    });
    expect(tokenRepo.deleteAllForUser).toHaveBeenCalledWith(ALICE);
  });

  it('dispatches a discreet push notification on incoming interest routing to /matches', async () => {
    const { tokenRepo, contextReader, pushSender } = createMocks();
    tokenRepo.findTokensByUserIds.mockImplementation(async (userIds) => {
      const map = new Map<string, string[]>();
      if (userIds.includes(BOB)) map.set(BOB, [TOKEN_BOB]);
      return map;
    });

    const handler = new HandlePushDomainEventsUseCase(tokenRepo, contextReader, pushSender);
    await handler.onInterestReceived({
      fromUserId: ALICE,
      toUserId: BOB,
      mode: 'DATING',
      decidedAt: FIXED_NOW,
    });

    expect(pushSender.sendToTokens).toHaveBeenCalledTimes(1);
    expect(pushSender.sendToTokens).toHaveBeenCalledWith([TOKEN_BOB], {
      title: "Quelqu'un s'intéresse à vous",
      body: 'Une personne souhaite démarrer un parcours OANYEH avec vous. Ouvrez vos matchs pour lui répondre.',
      data: {
        type: 'INTEREST_RECEIVED',
        route: '/matches',
        fromUserId: ALICE,
      },
    });
  });

  it('formats rich push previews for AUDIO, IMAGE, and VIDEO chat messages', async () => {
    const { tokenRepo, contextReader, pushSender } = createMocks();
    tokenRepo.findTokensByUserIds.mockResolvedValue(new Map([[BOB, [TOKEN_BOB]]]));

    const handler = new HandlePushDomainEventsUseCase(tokenRepo, contextReader, pushSender);

    // 1. Audio with duration -> 🎤 Message vocal (0:14)
    (contextReader.findChatMessageNotificationContext as jest.Mock).mockResolvedValueOnce({
      senderDisplayName: 'Alice',
      senderAvatarUrl: null,
      messagePreview: '🎤 Message vocal',
      mediaType: 'AUDIO',
      mediaDurationMs: 14000,
    });
    await handler.onChatMessageCreated({
      messageId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenLastCalledWith(
      [TOKEN_BOB],
      expect.objectContaining({ title: 'Alice', body: '🎤 Message vocal (0:14)' }),
    );

    // 2. Audio without duration -> 🎤 Message vocal
    (contextReader.findChatMessageNotificationContext as jest.Mock).mockResolvedValueOnce({
      senderDisplayName: 'Alice',
      senderAvatarUrl: null,
      messagePreview: '🎤 Message vocal',
      mediaType: 'AUDIO',
      mediaDurationMs: null,
    });
    await handler.onChatMessageCreated({
      messageId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenLastCalledWith(
      [TOKEN_BOB],
      expect.objectContaining({ title: 'Alice', body: '🎤 Message vocal' }),
    );

    // 3. Image default -> 📷 Photo
    (contextReader.findChatMessageNotificationContext as jest.Mock).mockResolvedValueOnce({
      senderDisplayName: 'Alice',
      senderAvatarUrl: null,
      messagePreview: '📷 Photo',
      mediaType: 'IMAGE',
      mediaDurationMs: null,
    });
    await handler.onChatMessageCreated({
      messageId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenLastCalledWith(
      [TOKEN_BOB],
      expect.objectContaining({ title: 'Alice', body: '📷 Photo' }),
    );

    // 4. Image with custom caption -> 📷 <caption...>
    (contextReader.findChatMessageNotificationContext as jest.Mock).mockResolvedValueOnce({
      senderDisplayName: 'Alice',
      senderAvatarUrl: null,
      messagePreview: 'Regarde ce coucher de soleil !',
      mediaType: 'IMAGE',
      mediaDurationMs: null,
    });
    await handler.onChatMessageCreated({
      messageId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenLastCalledWith(
      [TOKEN_BOB],
      expect.objectContaining({ title: 'Alice', body: '📷 Regarde ce coucher de soleil !' }),
    );

    // 5. Video default & custom caption
    (contextReader.findChatMessageNotificationContext as jest.Mock).mockResolvedValueOnce({
      senderDisplayName: 'Alice',
      senderAvatarUrl: null,
      messagePreview: '🎬 Vidéo',
      mediaType: 'VIDEO',
      mediaDurationMs: 8500,
    });
    await handler.onChatMessageCreated({
      messageId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd5',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenLastCalledWith(
      [TOKEN_BOB],
      expect.objectContaining({ title: 'Alice', body: '🎬 Vidéo' }),
    );

    (contextReader.findChatMessageNotificationContext as jest.Mock).mockResolvedValueOnce({
      senderDisplayName: 'Alice',
      senderAvatarUrl: null,
      messagePreview: 'Petit coucou de Lyon',
      mediaType: 'VIDEO',
      mediaDurationMs: 8500,
    });
    await handler.onChatMessageCreated({
      messageId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd6',
      conversationId: CONV_ID,
      senderId: ALICE,
      recipientId: BOB,
      createdAt: FIXED_NOW,
    });
    expect(pushSender.sendToTokens).toHaveBeenLastCalledWith(
      [TOKEN_BOB],
      expect.objectContaining({ title: 'Alice', body: '🎬 Petit coucou de Lyon' }),
    );
  });
});
