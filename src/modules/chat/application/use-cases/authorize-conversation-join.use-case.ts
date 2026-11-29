import { ConversationAccessPolicy } from '../../domain/policies/conversation-access.policy';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { AuthorizeConversationJoinInput } from '../dtos/chat.dtos';

export class AuthorizeConversationJoinUseCase {
  constructor(private readonly conversationRepo: IConversationRepository) {}

  async execute(input: AuthorizeConversationJoinInput): Promise<void> {
    const userId = normalizeUuid(input.userId);
    const conversationId = normalizeUuid(input.conversationId);

    const context = await this.conversationRepo.findAccessContext(conversationId);
    ConversationAccessPolicy.assertCanJoinRealtime(context, userId);
  }
}
