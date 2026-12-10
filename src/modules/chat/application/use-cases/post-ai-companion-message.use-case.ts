import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { AI_COMPANION_SENDER_ID, AiChatPromptKind } from '../../domain/entities/chat-types';
import { IAiChatCompanionPort } from '../../domain/ports/ai-chat-companion.port';
import { IChatAiContextReader } from '../../domain/ports/chat-ai-context-reader.port';
import { IChatRealtimePublisher } from '../../domain/ports/chat-realtime-publisher.port';
import { IChatUnitOfWork } from '../../domain/ports/chat-unit-of-work.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { MessageViewOutput } from '../dtos/chat.dtos';
import { ChatMapper } from '../mappers/chat.mapper';

export interface PostAiCompanionMessageInput {
  conversationId: string;
  promptKind: AiChatPromptKind;
  userPrompt?: string | null;
  focusTierNumber?: number | null;
  requireEnabled?: boolean;
}

const GENTLE_NUDGE_MIN_HUMAN_MESSAGES = 6;
const GENTLE_NUDGE_MIN_INTERVAL_MS = 5 * 60 * 1000;

export class PostAiCompanionMessageUseCase {
  constructor(
    private readonly contextReader: IChatAiContextReader,
    private readonly aiCompanion: IAiChatCompanionPort,
    private readonly unitOfWork: IChatUnitOfWork,
    private readonly realtimePublisher: IChatRealtimePublisher,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: PostAiCompanionMessageInput): Promise<MessageViewOutput | null> {
    const conversationId = normalizeUuid(input.conversationId);
    const context = await this.contextReader.findAiContext(conversationId);
    if (!context || context.isReadOnly || context.isBlockedOrClosed) {
      return null;
    }

    if ((input.requireEnabled ?? true) && !context.aiCompanionEnabled) {
      return null;
    }

    const replyBody = (
      await this.aiCompanion.generateReply({
        context,
        promptKind: input.promptKind,
        userPrompt: input.userPrompt,
        focusTierNumber: input.focusTierNumber,
      })
    ).trim();

    if (replyBody.length === 0) {
      return null;
    }

    const now = this.clock.now();
    const messageId = this.idGenerator.nextUuid();

    const created = await this.unitOfWork.runInTransaction(async (ctx) => {
      const msg = await ctx.messages.create({
        id: messageId,
        conversationId,
        senderId: null,
        senderType: 'AI_COMPANION',
        body: replyBody.slice(0, 2000),
        createdAt: now,
      });
      await ctx.conversations.updateLastMessageAt(conversationId, now);
      return msg;
    });

    await this.contextReader.markAiMessagePosted(conversationId, now);

    const payload = {
      messageId: created.id,
      conversationId: created.conversationId,
      senderId: AI_COMPANION_SENDER_ID,
      senderType: 'AI_COMPANION' as const,
      body: created.body,
      createdAt: created.createdAt.toISOString(),
    };

    if (this.realtimePublisher.emitAiMessageCreated) {
      this.realtimePublisher.emitAiMessageCreated(
        context.participantAId,
        context.participantBId,
        payload,
      );
    } else {
      this.realtimePublisher.emitMessageCreated(context.participantAId, payload);
      this.realtimePublisher.emitMessageCreated(context.participantBId, payload);
    }

    return ChatMapper.toMessageView(created);
  }

  async postWelcomeIfEmpty(rawConversationId: string): Promise<void> {
    const context = await this.contextReader.findAiContext(normalizeUuid(rawConversationId));
    if (
      !context ||
      context.isReadOnly ||
      context.isBlockedOrClosed ||
      !context.aiCompanionEnabled ||
      context.totalMessagesCount > 0
    ) {
      return;
    }

    await this.execute({
      conversationId: context.conversationId,
      promptKind: 'WELCOME',
      requireEnabled: true,
    });
  }

  async postSummaryReflection(rawJourneyId: string, tierNumber: number): Promise<void> {
    const conversationId = await this.contextReader.findConversationIdByJourneyId(rawJourneyId);
    if (!conversationId) {
      return;
    }

    await this.execute({
      conversationId,
      promptKind: 'TIER_SUMMARY',
      focusTierNumber: tierNumber,
      requireEnabled: true,
    });
  }

  async tryGentleNudge(rawConversationId: string, nowUtc: Date): Promise<void> {
    const context = await this.contextReader.findAiContext(normalizeUuid(rawConversationId));
    if (
      !context ||
      context.isReadOnly ||
      context.isBlockedOrClosed ||
      !context.aiCompanionEnabled
    ) {
      return;
    }

    if (context.humanMessagesSinceLastAi < GENTLE_NUDGE_MIN_HUMAN_MESSAGES) {
      return;
    }

    if (
      context.lastAiMessageAt &&
      nowUtc.getTime() - context.lastAiMessageAt.getTime() < GENTLE_NUDGE_MIN_INTERVAL_MS
    ) {
      return;
    }

    await this.execute({
      conversationId: context.conversationId,
      promptKind: 'GENTLE_NUDGE',
      requireEnabled: true,
    });
  }
}
