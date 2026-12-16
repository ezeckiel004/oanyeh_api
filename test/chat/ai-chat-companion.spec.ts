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
import { PrismaChatAiContextReader } from '../../src/modules/chat/infrastructure/prisma/prisma-chat-ai-context.reader';
import { LlmChatCompanionAdapter } from '../../src/modules/chat/infrastructure/adapters/llm-chat-companion.adapter';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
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
      latestCompletedTierHighlights: [
        {
          tierNumber: 1,
          promptText: 'Vacances plutôt improvisées ou planifiées ?',
          answerA: 'Improvisées au dernier moment',
          answerB: 'Tout planifié deux mois avant',
          aligned: false,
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

  it('enforces non-intrusive gentle nudge cadence (>= 8 human messages AND >= 15 min cooldown) with reflection pause', async () => {
    // 1) Too few messages (< 8)
    const fewMsgs = makeMocks(makeAiContext({ humanMessagesSinceLastAi: 7 }));
    await new PostAiCompanionMessageUseCase(
      fewMsgs.contextReader,
      fewMsgs.aiCompanion,
      fewMsgs.unitOfWork,
      fewMsgs.realtimePublisher,
      clock,
      idGen,
    ).tryGentleNudge(CONV_ID, FIXED_NOW);
    expect(fewMsgs.aiCompanion.generateReply).not.toHaveBeenCalled();

    // 2) Cooldown (< 15 minutes)
    const tooRecent = makeMocks(
      makeAiContext({
        humanMessagesSinceLastAi: 9,
        lastAiMessageAt: new Date(FIXED_NOW.getTime() - 10 * 60 * 1000),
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
        humanMessagesSinceLastAi: 8,
        lastAiMessageAt: new Date(FIXED_NOW.getTime() - 16 * 60 * 1000),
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

  it('LlmChatCompanionAdapter always passes completedSummaries & latestCompletedTierHighlights and enforces 220-char nudge cap', async () => {
    const longReply =
      'Votre duo sur le risotto est déjà mythique, mais sur les vacances vous êtes à l’opposé total ! Qui finit par céder entre improvisation et planning millimétré ? En tout cas ça promet des anecdotes mémorables très vite entre vous deux.';
    const llmClient = {
      isConfigured: true,
      generateText: jest.fn().mockResolvedValue(longReply),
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

    expect(reply.length).toBeLessThanOrEqual(220);
    expect(reply).toContain('risotto');
    expect((llmClient.generateText as jest.Mock).mock.calls).toHaveLength(1);
    const callOptions = (llmClient.generateText as jest.Mock).mock.calls[0][0];
    expect(callOptions.maxOutputTokens).toBe(180);
    const sentPayload = JSON.parse(callOptions.userPrompt);
    expect(sentPayload.completedSummaries).toHaveLength(1);
    expect(sentPayload.completedTierQuestionsAndAnswers).toHaveLength(1);
    expect(sentPayload.latestHumanMessage.text).toBe('Avec grand plaisir, j’adore ça !');
    expect(sentPayload.recentMessages).toHaveLength(2);
  });

  it('LlmChatCompanionAdapter retries once on forbidden verdict term and supports CUSTOM recall up to 750 chars', async () => {
    const llmClient = {
      isConfigured: true,
      generateText: jest
        .fn()
        .mockResolvedValueOnce('Attention, ce choix semble incompatible avec vos habitudes.')
        .mockResolvedValueOnce(
          'Vos deux regards sur les voyages se complètent joliment : quelle destination vous attire le plus ?',
        ),
    } as unknown as LlmJsonClient;

    const adapter = new LlmChatCompanionAdapter(llmClient);
    const reply = await adapter.generateReply({
      context: makeAiContext({ bothConsentedToAi: true }),
      promptKind: 'CUSTOM',
      userPrompt: '@Oanyeh tu en penses quoi ?',
    });

    expect((llmClient.generateText as jest.Mock).mock.calls).toHaveLength(2);
    expect((llmClient.generateText as jest.Mock).mock.calls[0][0].maxOutputTokens).toBe(520);
    expect(reply.length).toBeLessThanOrEqual(750);
    expect(reply).toContain('destination');
    const sentPayload = JSON.parse((llmClient.generateText as jest.Mock).mock.calls[0][0].userPrompt);
    expect(sentPayload.completedSummaries).toHaveLength(1);
    expect(sentPayload.completedTierQuestionsAndAnswers).toHaveLength(1);
  });

  it('LlmChatCompanionAdapter sends allCompletedTierHistory with participant names and preserves recall replies > 320 chars', async () => {
    const longRecallReply =
      'Au Palier 1 sur la question « Plutôt thé ou café ? », Zeki avait répondu Café noir et Ingrid avait répondu Thé vert — Matcha !. Et au Palier 2 sur « Week-end idéal en duo ? », Zeki avait choisi Roadtrip spontané sans itinéraire fixe tandis qu’Ingrid avait opté pour Maison calme avec cuisine maison.';
    expect(longRecallReply.length).toBeGreaterThan(280);

    const exactLongRecallReply =
      `${longRecallReply} Bref, vous équilibrez déjà très bien l’improvisation et le cocooning quand on relit vos anciens paliers !`;
    expect(exactLongRecallReply.length).toBeGreaterThan(320);
    expect(exactLongRecallReply.length).toBeLessThanOrEqual(750);

    const llmClient = {
      isConfigured: true,
      generateText: jest.fn().mockResolvedValueOnce(exactLongRecallReply),
    } as unknown as LlmJsonClient;

    const adapter = new LlmChatCompanionAdapter(llmClient);
    const reply = await adapter.generateReply({
      context: makeAiContext({
        participantADisplayName: 'Zeki',
        participantBDisplayName: 'Ingrid',
        completedTiersCount: 2,
        allCompletedTierHistory: [
          {
            tierNumber: 1,
            promptText: 'Plutôt thé ou café ?',
            answerA: 'Café noir',
            answerB: 'Thé vert — Matcha !',
            aligned: false,
          },
          {
            tierNumber: 2,
            promptText: 'Week-end idéal en duo ?',
            answerA: 'Roadtrip spontané',
            answerB: 'Maison calme',
            aligned: false,
          },
        ],
        recentMessages: [
          {
            senderRole: 'PARTICIPANT_A',
            body: '@Oanyeh on a oublié ce qu’on avait répondu au Palier 1 et au Palier 2 !',
            createdAt: FIXED_NOW,
          },
        ],
      }),
      promptKind: 'CUSTOM',
      userPrompt: '@Oanyeh on a oublié ce qu’on avait répondu au Palier 1 et au Palier 2 !',
    });

    const callOptions = (llmClient.generateText as jest.Mock).mock.calls[0][0];
    expect(callOptions.maxOutputTokens).toBe(520);
    expect(callOptions.systemPrompt).toContain('Zeki');
    expect(callOptions.systemPrompt).toContain('Ingrid');
    const sentPayload = JSON.parse(callOptions.userPrompt);
    expect(sentPayload.participants).toEqual({ memberA: 'Zeki', memberB: 'Ingrid' });
    expect(sentPayload.completedTierQuestionsAndAnswers).toEqual([
      {
        tierNumber: 1,
        question: 'Plutôt thé ou café ?',
        Zeki: 'Café noir',
        Ingrid: 'Thé vert — Matcha !',
        aligned: false,
      },
      {
        tierNumber: 2,
        question: 'Week-end idéal en duo ?',
        Zeki: 'Roadtrip spontané',
        Ingrid: 'Maison calme',
        aligned: false,
      },
    ]);
    expect(sentPayload.latestHumanMessage.speaker).toBe('Zeki');
    expect(reply).toBe(exactLongRecallReply);
  });

  it('LlmChatCompanionAdapter falls back cleanly to brief human reply (<= 220 chars) when unconfigured or on provider error', async () => {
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
    expect(unconfiguredReply.length).toBeLessThanOrEqual(220);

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
    expect(errorReply.length).toBeLessThanOrEqual(220);
  });

  it('PrismaChatAiContextReader extracts R1-safe latestCompletedTierHighlights and handles tiers without questions', async () => {
    const prismaStub = {
      conversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: CONV_ID,
          matchId: MATCH_ID,
          participantAId: USER_A,
          participantBId: USER_B,
          isReadOnly: false,
          aiCompanionEnabled: true,
          lastAiMessageAt: null,
          match: {
            status: 'ACTIVE',
            effectiveMode: 'DATING',
            journey: {
              faithMode: 'WITHOUT_FAITH',
              totalTiers: 30,
              tiers: [
                {
                  tierNumber: 2,
                  status: 'IN_PROGRESS',
                  questions: [
                    {
                      question: {
                        variants: [{ faithMode: 'WITHOUT_FAITH', promptText: 'Secret tier 2', options: [] }],
                      },
                      answers: [
                        { authorUserId: USER_A, selectedOptionKey: null, textResponse: 'Secret A' },
                      ],
                    },
                  ],
                },
                {
                  tierNumber: 1,
                  status: 'COMPLETED',
                  questions: [
                    {
                      question: {
                        variants: [
                          {
                            faithMode: 'WITHOUT_FAITH',
                            promptText: 'Plutôt thé ou café ?',
                            options: [
                              { optionKey: 'OPT_1', label: 'Café noir' },
                              { optionKey: 'OPT_2', label: 'Thé vert' },
                            ],
                          },
                        ],
                      },
                      answers: [
                        { authorUserId: USER_A, selectedOptionKey: 'OPT_1', textResponse: null },
                        { authorUserId: USER_B, selectedOptionKey: 'OPT_2', textResponse: 'Matcha !' },
                      ],
                    },
                    {
                      question: {
                        variants: [
                          {
                            faithMode: 'WITHOUT_FAITH',
                            promptText: 'Sortie du vendredi ?',
                            options: [{ optionKey: 'OPT_1', label: 'Cinéma' }],
                          },
                        ],
                      },
                      answers: [
                        { authorUserId: USER_A, selectedOptionKey: 'OPT_1', textResponse: null },
                        { authorUserId: USER_B, selectedOptionKey: 'OPT_1', textResponse: null },
                      ],
                    },
                  ],
                },
              ],
              summaries: [],
            },
          },
          messages: [],
          _count: { messages: 0 },
        }),
      },
      userBlock: { findFirst: jest.fn().mockResolvedValue(null) },
      userConsent: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    const reader = new PrismaChatAiContextReader(prismaStub);
    const ctx = await reader.findAiContext(CONV_ID);

    expect(ctx).not.toBeNull();
    expect(ctx?.completedTiersCount).toBe(1);
    expect(ctx?.allCompletedTierHistory).toEqual([
      {
        tierNumber: 1,
        promptText: 'Plutôt thé ou café ?',
        answerA: 'Café noir',
        answerB: 'Thé vert — Matcha !',
        aligned: false,
      },
      {
        tierNumber: 1,
        promptText: 'Sortie du vendredi ?',
        answerA: 'Cinéma',
        answerB: 'Cinéma',
        aligned: true,
      },
    ]);
    expect(ctx?.latestCompletedTierHighlights).toEqual(ctx?.allCompletedTierHistory);
  });

  it('PrismaChatAiContextReader loads ALL completed tiers chronologically with participant names and excludes IN_PROGRESS tiers (R1)', async () => {
    const prismaStub = {
      conversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: CONV_ID,
          matchId: MATCH_ID,
          participantAId: USER_A,
          participantBId: USER_B,
          participantA: { profile: { displayName: 'Zeki' } },
          participantB: { profile: { displayName: 'Ingrid' } },
          isReadOnly: false,
          aiCompanionEnabled: true,
          lastAiMessageAt: null,
          match: {
            status: 'ACTIVE',
            effectiveMode: 'DATING',
            journey: {
              faithMode: 'WITHOUT_FAITH',
              totalTiers: 30,
              tiers: [
                {
                  tierNumber: 2,
                  status: 'COMPLETED',
                  questions: [
                    {
                      question: {
                        variants: [
                          {
                            faithMode: 'WITHOUT_FAITH',
                            promptText: 'Plutôt ville ou campagne ?',
                            options: [
                              { optionKey: 'OPT_1', label: 'Ville animée' },
                              { optionKey: 'OPT_2', label: 'Campagne calme' },
                            ],
                          },
                        ],
                      },
                      answers: [
                        { authorUserId: USER_A, selectedOptionKey: 'OPT_1', textResponse: null },
                        { authorUserId: USER_B, selectedOptionKey: 'OPT_2', textResponse: 'Pour respirer' },
                      ],
                    },
                  ],
                },
                {
                  tierNumber: 1,
                  status: 'COMPLETED',
                  questions: [
                    {
                      question: {
                        variants: [
                          {
                            faithMode: 'WITHOUT_FAITH',
                            promptText: 'Premier voyage ensemble ?',
                            options: [],
                          },
                        ],
                      },
                      answers: [
                        { authorUserId: USER_A, selectedOptionKey: null, textResponse: 'Dakar' },
                        { authorUserId: USER_B, selectedOptionKey: null, textResponse: 'Lisbonne' },
                      ],
                    },
                  ],
                },
                {
                  tierNumber: 3,
                  status: 'IN_PROGRESS',
                  questions: [
                    {
                      question: {
                        variants: [{ faithMode: 'WITHOUT_FAITH', promptText: 'Secret palier 3', options: [] }],
                      },
                      answers: [
                        { authorUserId: USER_A, selectedOptionKey: null, textResponse: 'Réponse secrète' },
                      ],
                    },
                  ],
                },
              ],
              summaries: [],
            },
          },
          messages: [],
          _count: { messages: 0 },
        }),
      },
      userBlock: { findFirst: jest.fn().mockResolvedValue(null) },
      userConsent: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    const reader = new PrismaChatAiContextReader(prismaStub);
    const ctx = await reader.findAiContext(CONV_ID);

    expect(ctx).not.toBeNull();
    expect(ctx?.participantADisplayName).toBe('Zeki');
    expect(ctx?.participantBDisplayName).toBe('Ingrid');
    expect(ctx?.completedTiersCount).toBe(2);
    expect(ctx?.allCompletedTierHistory).toEqual([
      {
        tierNumber: 1,
        promptText: 'Premier voyage ensemble ?',
        answerA: 'Dakar',
        answerB: 'Lisbonne',
        aligned: false,
      },
      {
        tierNumber: 2,
        promptText: 'Plutôt ville ou campagne ?',
        answerA: 'Ville animée',
        answerB: 'Campagne calme — Pour respirer',
        aligned: false,
      },
    ]);
    expect(ctx?.latestCompletedTierHighlights).toEqual([
      {
        tierNumber: 2,
        promptText: 'Plutôt ville ou campagne ?',
        answerA: 'Ville animée',
        answerB: 'Campagne calme — Pour respirer',
        aligned: false,
      },
    ]);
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
