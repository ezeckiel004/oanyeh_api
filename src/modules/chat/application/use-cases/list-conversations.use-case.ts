import {
  buildPagePaginationMeta,
  normalizePagePagination,
} from '../../../../shared/domain/pagination';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IChatMediaStoragePort } from '../../domain/ports/chat-media-storage.port';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { ListConversationsInput, ListConversationsOutput } from '../dtos/chat.dtos';
import { ChatMapper } from '../mappers/chat.mapper';

export class ListConversationsUseCase {
  constructor(
    private readonly conversationRepo: IConversationRepository,
    private readonly clock: IClock,
    private readonly mediaStorage?: IChatMediaStoragePort,
  ) {}

  async execute(input: ListConversationsInput): Promise<ListConversationsOutput> {
    const userId = normalizeUuid(input.userId);
    const { page, limit } = normalizePagePagination(input.page, input.limit, 50);
    const nowUtc = this.clock.now();

    const { items, total, callerCoordinates } =
      await this.conversationRepo.findConversationsForUser(userId, page, limit);

    const mappedItems = await Promise.all(
      items.map(async (row) => {
        const mediaUrl =
          row.lastMessage?.mediaKey && this.mediaStorage
            ? (await this.mediaStorage.resolveReadUrl(row.lastMessage.mediaKey)) || null
            : (row.lastMessage?.mediaUrl ?? null);
        return ChatMapper.toConversationListItem(row, callerCoordinates, nowUtc, mediaUrl);
      }),
    );

    return {
      items: mappedItems,
      pagination: buildPagePaginationMeta(page, limit, total),
    };
  }
}
