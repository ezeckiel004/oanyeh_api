import { ConversationAccessPolicy } from '../../domain/policies/conversation-access.policy';
import { IChatAiContextReader } from '../../domain/ports/chat-ai-context-reader.port';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { ToggleAiCompanionInput, ToggleAiCompanionOutput } from '../dtos/chat.dtos';

export class ToggleAiCompanionUseCase {
  constructor(
    private readonly conversationRepo: IConversationRepository,
    private readonly aiContextReader: IChatAiContextReader,
  ) {}

  async execute(input: ToggleAiCompanionInput): Promise<ToggleAiCompanionOutput> {
    const userId = normalizeUuid(input.userId);
    const conversationId = normalizeUuid(input.conversationId);

    const accessContext = await this.conversationRepo.findAccessContext(conversationId);
    ConversationAccessPolicy.assertCanRead(accessContext, userId);

    await this.aiContextReader.updateAiCompanionEnabled(conversationId, input.enabled);

    return {
      conversationId,
      aiCompanionEnabled: input.enabled,
    };
  }
}
