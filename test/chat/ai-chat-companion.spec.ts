import { PostAiCompanionMessageUseCase } from '../../src/modules/chat/application/use-cases/post-ai-companion-message.use-case';
import { ToggleAiCompanionUseCase } from '../../src/modules/chat/application/use-cases/toggle-ai-companion.use-case';
import { TriggerAiChatPromptUseCase } from '../../src/modules/chat/application/use-cases/trigger-ai-chat-prompt.use-case';
import { AI_COMPANION_SENDER_ID } from '../../src/modules/chat/domain/entities/chat-types';
import { IAiChatCompanionPort } from '../../src/modules/chat/domain/ports/ai-chat-companion.port';
import {
  ChatAiContextData,
  IChatAiContextReader,
} from '../../src/modules/chat/domain/ports/chat-ai-context-reader.port';
import { IChatRateLimiter } from '../../src/modules/chat/domain/ports/chat-rate-limiter.port';
import { IChatRealtimePublisher } from '../../src/modules/chat/domain/ports/chat-realtime-publisher.port';
import { IChatUnitOfWork } from '../../src/modules/chat/domain/ports/chat-unit-of-work.port';
import { IConversationRepository } from '../../src/modules/chat/domain/ports/conversation.repository.port';
import { IMessageRepository } from '../../src/modules/chat/domain/ports/message.repository.port';
import { LlmChatCompanionAdapter } from '../../src/modules/chat/infrastructure/adapters/llm-chat-companion.adapter';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { LlmJsonClient } from '../../src/shared/infrastructure/ai/llm-json.client';

describe('Chat AI Companion « Oanyeh » (unit)', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const CONV_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const MATCH_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const MSG_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const FIXED_NOW = new Date('2026-12-10T15:00:00.000Z');

  const clock: IClock = {
    now: () => new Date(FIXED_NOW.getTime()),
    todayUtcDateString: () => '2026-12-10',
  };
  const idGen: IIdGenerator = {
    nextUuid: () => MSG_ID,
  };

  function makeAiContext(overrides: Partial<ChatAiContextData> = {}): ChatAiContextData {
    return {
      conversationId: CONV_ID,
      matchId: MATCH_ID,
      participantAId: USER_A,
      participantBId: USER_B,
      mode: 'DATING',
      isReadOnly: false,
      isBlockedOrClosed: false,
      aiCompanionEnabled: true,
      lastAiMessageAt: null,
      humanMessagesSinceLastAi: 6,
      totalMessagesCount: 6,
      bothConsentedToAi: true,
      completedTiersCount: 1,
      totalTiers: 30,
      completedSummaries: [
        {
          tierNumber: 1,
          headline: 'Belles bases',
          summaryText: 'Valeurs alignées',
          sharedPoints: ['Humour'],
          topicsToExplore: ['Voyages'],
          convergencePercentage: 85,
        },
      ],
      recentMessages: [],
      ...overrides,
    };
  }

  function makeMocks(ctx: ChatAiContextData | null = makeAiContext()) {
    const contextReader: jest.Mocked<IChatAiContextReader> = {
      findAiContext: jest.fn().mockResolvedValue(ctx),
      findConversationIdByJourneyId: jest.fn().mockResolvedValue(CONV_ID),
      updateAiCompanionEnabled: jest.fn().mockResolvedValue(undefined),
      markAiMessagePosted: jest.fn().mockResolvedValue(undefined),
    };
    const aiCompanion: jest.Mocked<IAiChatCompanionPort> = {
      generateReply: jest
        .fn()
        .mockResolvedValue('Quelle aventure spontanée aimeriez-vous tenter ce week-end ?'),
    };
    const conversationRepo = {
      findConversationsForUser: jest.fn(),
      findAccessContext: jest.fn().mockResolvedValue({
        conversation: {
          id: CONV_ID,
          matchId: MATCH_ID,
          participantAId: USER_A,
          participantBId: USER_B,
          isReadOnly: false,
          aiCompanionEnabled: true,
          lastAiMessageAt: null,
          lastMessageAt: null,
          createdAt: FIXED_NOW,
        },
        matchStatus: 'ACTIVE',
        partnerAccountStatus: 'ACTIVE',
        isBlockedEitherWay: false,
      }),
      updateLastMessageAt: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<IConversationRepository>;

    const messageRepo = {
      create: jest.fn(async (data) => ({
        id: data.id,
        conversationId: data.conversationId,
        senderId: data.senderId,
        senderType: data.senderType ?? 'AI_COMPANION',
        body: data.body,
        readAt: null,
        createdAt: data.createdAt,
      })),
    } as unknown as jest.Mocked<IMessageRepository>;

    const unitOfWork: IChatUnitOfWork = {
      runInTransaction: jest.fn(async (work) =>
        work({
          conversations: conversationRepo,
          messages: messageRepo,
        }),
      ),
    };

    const realtimePublisher = {
      emitMessageCreated: jest.fn(),
      emitAiMessageCreated: jest.fn(),
    } as unknown as jest.Mocked<IChatRealtimePublisher>;

    const rateLimiter: jest.Mocked<IChatRateLimiter> = {
      consumeSendMessageSlot: jest.fn().mockResolvedValue(true),
    };

    return {
      contextReader,
      aiCompanion,
      conversationRepo,
      messageRepo,
      unitOfWork,
      realtimePublisher,
      rateLimiter,
    };
  }

  it('persists AI_COMPANION message and broadcasts via emitAiMessageCreated', async () => {
    const mocks = makeMocks();
    const useCase = new PostAiCompanionMessageUseCase(
      mocks.contextReader,
      mocks.aiCompanion,
      mocks.unitOfWork,
      mocks.realtimePublisher,
      clock,
      idGen,
    );

    const out = await useCase.execute({
      conversationId: CONV_ID,
      promptKind: 'FUN_QUESTION',
    });

    expect(out?.senderType).toBe('AI_COMPANION');
    expect(out?.senderId).toBe(AI_COMPANION_SENDER_ID);
    expect(mocks.messageRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        senderId: null,
        senderType: 'AI_COMPANION',
      }),
    );
    expect(mocks.contextReader.markAiMessagePosted).toHaveBeenCalledWith(CONV_ID, FIXED_NOW);
    expect(mocks.realtimePublisher.emitAiMessageCreated).toHaveBeenCalledWith(
      USER_A,
      USER_B,
      expect.objectContaining({
        senderId: AI_COMPANION_SENDER_ID,
        senderType: 'AI_COMPANION',
      }),
    );
  });

  it('enforces active gentle nudge cadence (>= 2 human messages AND >= 25s cooldown) with reflection pause', async () => {
    // 1) Too few messages (< 2)
    const fewMsgs = makeMocks(makeAiContext({ humanMessagesSinceLastAi: 1 }));
    await new PostAiCompanionMessageUseCase(
      fewMsgs.contextReader,
      fewMsgs.aiCompanion,
      fewMsgs.unitOfWork,
      fewMsgs.realtimePublisher,
      clock,
      idGen,
    ).tryGentleNudge(CONV_ID, FIXED_NOW);
    expect(fewMsgs.aiCompanion.generateReply).not.toHaveBeenCalled();

    // 2) Cooldown (< 25 seconds)
    const tooRecent = makeMocks(
      makeAiContext({
        humanMessagesSinceLastAi: 3,
        lastAiMessageAt: new Date(FIXED_NOW.getTime() - 10 * 1000),
      }),
    );
    await new PostAiCompanionMessageUseCase(
      tooRecent.contextReader,
      tooRecent.aiCompanion,
      tooRecent.unitOfWork,
      tooRecent.realtimePublisher,
      clock,
      idGen,
    ).tryGentleNudge(CONV_ID, FIXED_NOW);
    expect(tooRecent.aiCompanion.generateReply).not.toHaveBeenCalled();

    // 3) Both conditions satisfied -> waits reflection pause, re-reads context, and posts nudge
    const sleepMock = jest.fn().mockResolvedValue(undefined);
    const ready = makeMocks(
      makeAiContext({
        humanMessagesSinceLastAi: 2,
        lastAiMessageAt: new Date(FIXED_NOW.getTime() - 30 * 1000),
      }),
    );
    await new PostAiCompanionMessageUseCase(
      ready.contextReader,
      ready.aiCompanion,
      ready.unitOfWork,
      ready.realtimePublisher,
      clock,
      idGen,
      sleepMock,
    ).tryGentleNudge(CONV_ID, FIXED_NOW);
    expect(sleepMock).toHaveBeenCalledWith(2200);
    expect(ready.aiCompanion.generateReply).toHaveBeenCalledTimes(1);
  });

  it('LlmChatCompanionAdapter uses real Gemini even without AI_SUMMARY_PROCESSING consent, omitting summaries (R4)', async () => {
    const llmClient = {
      isConfigured: true,
      generateText: jest
        .fn()
        .mockResolvedValue('J’aime beaucoup votre enthousiasme sur la cuisine maison ! Qui prépare le meilleur plat ?'),
    } as unknown as LlmJsonClient;

    const adapter = new LlmChatCompanionAdapter(llmClient);
    const ctx = makeAiContext({
      bothConsentedToAi: false,
      recentMessages: [
        {
          senderRole: 'PARTICIPANT_A',
          body: 'On se tente un risotto ce week-end ?',
          createdAt: FIXED_NOW,
        },
        {
          senderRole: 'PARTICIPANT_B',
          body: 'Avec grand plaisir, j’adore ça !',
          createdAt: FIXED_NOW,
        },
      ],
    });

    const reply = await adapter.generateReply({
      context: ctx,
      promptKind: 'GENTLE_NUDGE',
    });

    expect(reply).toContain('cuisine maison');
    expect((llmClient.generateText as jest.Mock).mock.calls).toHaveLength(1);
    const sentPayload = JSON.parse((llmClient.generateText as jest.Mock).mock.calls[0][0].userPrompt);
    expect(sentPayload.completedSummaries).toEqual([]);
    expect(sentPayload.latestHumanMessage.text).toBe('Avec grand plaisir, j’adore ça !');
    expect(sentPayload.recentMessages).toHaveLength(2);
  });

  it('LlmChatCompanionAdapter includes completedSummaries when both consented and retries once on forbidden verdict term', async () => {
    const llmClient = {
      isConfigured: true,
      generateText: jest
        .fn()
        .mockResolvedValueOnce('Attention, ce choix semble incompatible avec vos habitudes.')
        .mockResolvedValueOnce('Vos deux regards sur les voyages se complètent joliment : quelle destination vous attire le plus ?'),
    } as unknown as LlmJsonClient;

    const adapter = new LlmChatCompanionAdapter(llmClient);
    const reply = await adapter.generateReply({
      context: makeAiContext({ bothConsentedToAi: true }),
      promptKind: 'CUSTOM',
      userPrompt: '@Oanyeh tu en penses quoi ?',
    });

    expect((llmClient.generateText as jest.Mock).mock.calls).toHaveLength(2);
    expect(reply).toContain('destinations'.slice(0, 11));
    const sentPayload = JSON.parse((llmClient.generateText as jest.Mock).mock.calls[0][0].userPrompt);
    expect(sentPayload.completedSummaries).toHaveLength(1);
  });

  it('LlmChatCompanionAdapter falls back cleanly when unconfigured or on provider error', async () => {
    const unconfiguredClient = {
      isConfigured: false,
      generateText: jest.fn(),
    } as unknown as LlmJsonClient;
    const unconfiguredReply = await new LlmChatCompanionAdapter(unconfiguredClient).generateReply({
      context: makeAiContext({ bothConsentedToAi: true }),
      promptKind: 'GENTLE_NUDGE',
    });
    expect(unconfiguredClient.generateText).not.toHaveBeenCalled();
    expect(unconfiguredReply.length).toBeGreaterThan(20);

    const failingClient = {
      isConfigured: true,
      generateText: jest.fn().mockRejectedValue(new Error('Gemini timeout')),
    } as unknown as LlmJsonClient;
    const errorReply = await new LlmChatCompanionAdapter(failingClient).generateReply({
      context: makeAiContext({ bothConsentedToAi: false }),
      promptKind: 'CUSTOM',
      userPrompt: 'Salut @Oanyeh',
    });
    expect(failingClient.generateText).toHaveBeenCalledTimes(1);
    expect(errorReply.length).toBeGreaterThan(20);
  });

  it('respects aiCompanionEnabled=false for proactive nudges and updates state via ToggleAiCompanionUseCase', async () => {
    const paused = makeMocks(makeAiContext({ aiCompanionEnabled: false }));
    const postUseCase = new PostAiCompanionMessageUseCase(
      paused.contextReader,
      paused.aiCompanion,
      paused.unitOfWork,
      paused.realtimePublisher,
      clock,
      idGen,
    );

    await postUseCase.tryGentleNudge(CONV_ID, FIXED_NOW);
    expect(paused.aiCompanion.generateReply).not.toHaveBeenCalled();

    const toggleUseCase = new ToggleAiCompanionUseCase(paused.conversationRepo, paused.contextReader);
    const toggled = await toggleUseCase.execute({
      userId: USER_A,
      conversationId: CONV_ID,
      enabled: false,
    });
    expect(toggled).toEqual({ conversationId: CONV_ID, aiCompanionEnabled: false });
    expect(paused.contextReader.updateAiCompanionEnabled).toHaveBeenCalledWith(CONV_ID, false);

    // Explicit TriggerAiChatPromptUseCase can still answer when manually triggered
    const triggerUseCase = new TriggerAiChatPromptUseCase(
      paused.conversationRepo,
      paused.rateLimiter,
      postUseCase,
      clock,
    );
    const msg = await triggerUseCase.execute({
      userId: USER_A,
      conversationId: CONV_ID,
      promptKind: 'ICEBREAKER',
    });
    expect(msg.senderType).toBe('AI_COMPANION');
  });
});
