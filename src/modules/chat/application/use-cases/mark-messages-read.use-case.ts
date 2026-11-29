import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { ChatMessagesReadEvent } from '../../../../shared/events/chat.events';
import { MessageNotFoundError } from '../../domain/errors/chat.errors';
import { ConversationAccessPolicy } from '../../domain/policies/conversation-access.policy';
import { IChatRealtimePublisher } from '../../domain/ports/chat-realtime-publisher.port';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { IMessageRepository } from '../../domain/ports/message.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { MarkMessagesReadInput, MarkMessagesReadOutput } from '../dtos/chat.dtos';

export class MarkMessagesReadUseCase {
  constructor(
    private readonly conversationRepo: IConversationRepository,
    private readonly messageRepo: IMessageRepository,
    private readonly eventBus: IDomainEventBus,
    private readonly realtimePublisher: IChatRealtimePublisher,
    private readonly clock: IClock,
  ) {}

  async execute(input: MarkMessagesReadInput): Promise<MarkMessagesReadOutput> {
    const readerId = normalizeUuid(input.userId);
    const conversationId = normalizeUuid(input.conversationId);
    const lastReadMessageId = normalizeUuid(input.lastReadMessageId);

    const accessContext = await this.conversationRepo.findAccessContext(conversationId);
    ConversationAccessPolicy.assertCanRead(accessContext, readerId);

    const targetMessage = await this.messageRepo.findByIdInConversation(
      conversationId,
      lastReadMessageId,
    );
    if (!targetMessage) {
      throw new MessageNotFoundError();
    }

    const now = this.clock.now();
    await this.messageRepo.markAsReadUpTo(
      conversationId,
      readerId,
      targetMessage.createdAt,
      targetMessage.id,
      now,
    );

    await this.eventBus.publish(
      new ChatMessagesReadEvent(
        {
          conversationId,
          readerId,
          lastReadMessageId: targetMessage.id,
          readAt: now,
        },
        undefined,
        now,
      ),
    );

    const readAtIso = now.toISOString();
    this.realtimePublisher.emitMessagesRead({
      conversationId,
      readerId,
      lastReadMessageId: targetMessage.id,
      readAt: readAtIso,
    });

    return {
      conversationId,
      readerId,
      lastReadMessageId: targetMessage.id,
      readAt: readAtIso,
    };
  }
}
