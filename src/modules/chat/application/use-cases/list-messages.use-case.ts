import { ConversationAccessPolicy } from '../../domain/policies/conversation-access.policy';
import { CursorPagination, CursorPosition } from '../../domain/policies/cursor-pagination.policy';
import { IChatMediaStoragePort } from '../../domain/ports/chat-media-storage.port';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { IMessageRepository } from '../../domain/ports/message.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { ListMessagesInput, ListMessagesOutput } from '../dtos/chat.dtos';
import { ChatMapper } from '../mappers/chat.mapper';

export class ListMessagesUseCase {
  constructor(
    private readonly conversationRepo: IConversationRepository,
    private readonly messageRepo: IMessageRepository,
    private readonly mediaStorage?: IChatMediaStoragePort,
  ) {}

  async execute(input: ListMessagesInput): Promise<ListMessagesOutput> {
    const userId = normalizeUuid(input.userId);
    const conversationId = normalizeUuid(input.conversationId);
    const limit = CursorPagination.normalizeLimit(input.limit);
    const cursorPosition: CursorPosition | undefined =
      input.cursor !== undefined && input.cursor.trim().length > 0
        ? CursorPagination.decode(input.cursor)
        : undefined;

    const accessContext = await this.conversationRepo.findAccessContext(conversationId);
    const authorized = ConversationAccessPolicy.assertCanRead(accessContext, userId);

    const fetched = await this.messageRepo.findPageByCursor(
      conversationId,
      limit + 1,
      cursorPosition,
    );
    const page = CursorPagination.buildPage(fetched, limit);

    const items = await Promise.all(
      page.items.map(async (msg) => {
        const mediaUrl =
          msg.mediaKey && this.mediaStorage
            ? (await this.mediaStorage.resolveReadUrl(msg.mediaKey)) || null
            : (msg.mediaUrl ?? null);
        return ChatMapper.toMessageView(msg, mediaUrl);
      }),
    );

    return {
      items,
      aiCompanionEnabled: authorized.conversation.aiCompanionEnabled ?? true,
      nextCursor: page.meta.nextCursor,
      hasMore: page.meta.hasMore,
    };
  }
}
