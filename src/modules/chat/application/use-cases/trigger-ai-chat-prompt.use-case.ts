import { ForbiddenDomainError } from '../../../../shared/domain/domain-error';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { ChatRateLimitExceededError } from '../../domain/errors/chat.errors';
import { ConversationAccessPolicy } from '../../domain/policies/conversation-access.policy';
import { IChatRateLimiter } from '../../domain/ports/chat-rate-limiter.port';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { MessageViewOutput, TriggerAiPromptInput } from '../dtos/chat.dtos';
import { PostAiCompanionMessageUseCase } from './post-ai-companion-message.use-case';

export class TriggerAiChatPromptUseCase {
  constructor(
    private readonly conversationRepo: IConversationRepository,
    private readonly rateLimiter: IChatRateLimiter,
    private readonly postAiCompanionMessageUseCase: PostAiCompanionMessageUseCase,
    private readonly clock: IClock,
  ) {}

  async execute(input: TriggerAiPromptInput): Promise<MessageViewOutput> {
    const userId = normalizeUuid(input.userId);
    const conversationId = normalizeUuid(input.conversationId);

    const accessContext = await this.conversationRepo.findAccessContext(conversationId);
    ConversationAccessPolicy.assertCanSend(accessContext, userId);

    const now = this.clock.now();
    const allowed = await this.rateLimiter.consumeSendMessageSlot(userId, now);
    if (!allowed) {
      throw new ChatRateLimitExceededError();
    }

    const created = await this.postAiCompanionMessageUseCase.execute({
      conversationId,
      promptKind: input.promptKind,
      userPrompt: input.userPrompt ?? null,
      requireEnabled: false,
    });

    if (!created) {
      throw new ForbiddenDomainError(
        'AI_COMPANION_UNAVAILABLE',
        "Oanyeh ne peut pas intervenir dans cette conversation pour l'instant.",
      );
    }

    return created;
  }
}
