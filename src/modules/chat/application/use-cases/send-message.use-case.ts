import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { ChatMessageCreatedEvent } from '../../../../shared/events/chat.events';
import {
  ChatRateLimitExceededError,
  InvalidClientMessageIdError,
  InvalidReplyToMessageIdError,
  MessageNotFoundError,
} from '../../domain/errors/chat.errors';
import { ConversationAccessPolicy } from '../../domain/policies/conversation-access.policy';
import { IChatRateLimiter } from '../../domain/ports/chat-rate-limiter.port';
import { IChatRealtimePublisher } from '../../domain/ports/chat-realtime-publisher.port';
import { IChatUnitOfWork } from '../../domain/ports/chat-unit-of-work.port';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { MessageBody } from '../../domain/value-objects/message-body.vo';
import { isValidUuidV4, normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { SendMessageInput, SendMessageOutput } from '../dtos/chat.dtos';
import { ChatMapper } from '../mappers/chat.mapper';
import { PostAiCompanionMessageUseCase } from './post-ai-companion-message.use-case';

const OANYEH_TAG_REGEX = /(?:^|[\s([{"'«])@oanyeh\b/i;
const OANYEH_NAME_REGEX = /\boanyeh\b/i;

export class SendMessageUseCase {
  constructor(
    private readonly conversationRepo: IConversationRepository,
    private readonly unitOfWork: IChatUnitOfWork,
    private readonly rateLimiter: IChatRateLimiter,
    private readonly eventBus: IDomainEventBus,
    private readonly realtimePublisher: IChatRealtimePublisher,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
    private readonly postAiCompanionMessageUseCase?: PostAiCompanionMessageUseCase,
  ) {}

  async execute(input: SendMessageInput): Promise<SendMessageOutput> {
    const senderId = normalizeUuid(input.userId);
    const conversationId = normalizeUuid(input.conversationId);
    const clientMessageId = this.normalizeClientMessageId(input.clientMessageId);
    const replyToMessageId = this.normalizeReplyToMessageId(input.replyToMessageId);

    const accessContext = await this.conversationRepo.findAccessContext(conversationId);
    const authorized = ConversationAccessPolicy.assertCanSend(accessContext, senderId);
    const recipientId = ConversationAccessPolicy.getRecipientId(authorized.conversation, senderId);

    const validatedBody = MessageBody.create(input.body);
    const now = this.clock.now();

    const allowed = await this.rateLimiter.consumeSendMessageSlot(senderId, now);
    if (!allowed) {
      throw new ChatRateLimitExceededError();
    }

    const messageId = this.idGenerator.nextUuid();
    const created = await this.unitOfWork.runInTransaction(async (ctx) => {
      let resolvedReplyToId: string | null = null;
      if (replyToMessageId) {
        const target = await ctx.messages.findByIdInConversation(conversationId, replyToMessageId);
        if (!target) {
          throw new MessageNotFoundError();
        }
        resolvedReplyToId = target.id;
      }

      const message = await ctx.messages.create({
        id: messageId,
        conversationId,
        senderId,
        senderType: 'USER',
        replyToMessageId: resolvedReplyToId,
        body: validatedBody.value,
        createdAt: now,
      });
      await ctx.conversations.updateLastMessageAt(conversationId, now);
      return message;
    });

    await this.eventBus.publish(
      new ChatMessageCreatedEvent(
        {
          messageId: created.id,
          conversationId: created.conversationId,
          senderId: created.senderId ?? senderId,
          recipientId,
          ...(clientMessageId ? { clientMessageId } : {}),
          createdAt: created.createdAt,
        },
        undefined,
        now,
      ),
    );

    const view = ChatMapper.toMessageView(created);

    this.realtimePublisher.emitMessageCreated(recipientId, {
      messageId: view.messageId,
      conversationId: view.conversationId,
      ...(clientMessageId ? { clientMessageId } : {}),
      senderId: view.senderId,
      senderType: view.senderType,
      replyToMessageId: view.replyToMessageId ?? null,
      replyTo: view.replyTo ?? null,
      body: view.body,
      createdAt: view.createdAt,
    });

    if (this.postAiCompanionMessageUseCase) {
      const companionUseCase = this.postAiCompanionMessageUseCase;
      const aiEnabled = authorized.conversation.aiCompanionEnabled ?? true;
      const isExplicitTag = OANYEH_TAG_REGEX.test(validatedBody.value);
      const isNamedMention = OANYEH_NAME_REGEX.test(validatedBody.value);
      const isReplyToAi = created.replyTo?.senderType === 'AI_COMPANION';

      setImmediate(() => {
        if (isExplicitTag || (aiEnabled && (isNamedMention || isReplyToAi))) {
          const replyContext =
            isReplyToAi && created.replyTo
              ? `[Réponse à ton message précédent : "${created.replyTo.body.slice(0, 160)}"] ${validatedBody.value}`
              : validatedBody.value;
          void companionUseCase
            .execute({
              conversationId,
              promptKind: 'CUSTOM',
              userPrompt: replyContext,
              requireEnabled: !isExplicitTag,
              thinkingDelayMs: 1600,
            })
            .catch(() => undefined);
        } else if (aiEnabled) {
          void companionUseCase.tryGentleNudge(conversationId, now).catch(() => undefined);
        }
      });
    }

    return {
      ...view,
      ...(clientMessageId ? { clientMessageId } : {}),
    };
  }

  private normalizeReplyToMessageId(raw?: string | null): string | null {
    if (raw === undefined || raw === null) {
      return null;
    }
    if (typeof raw !== 'string') {
      throw new InvalidReplyToMessageIdError();
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }
    if (!isValidUuidV4(trimmed)) {
      throw new InvalidReplyToMessageIdError();
    }
    return normalizeUuid(trimmed);
  }

  private normalizeClientMessageId(raw?: string): string | undefined {
    if (raw === undefined) {
      return undefined;
    }
    if (typeof raw !== 'string') {
      throw new InvalidClientMessageIdError();
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed.length > 64) {
      throw new InvalidClientMessageIdError();
    }
    return isValidUuidV4(trimmed) ? trimmed.toLowerCase() : trimmed;
  }
}
