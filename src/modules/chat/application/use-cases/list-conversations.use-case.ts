import {
  buildPagePaginationMeta,
  normalizePagePagination,
} from '../../../../shared/domain/pagination';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { ListConversationsInput, ListConversationsOutput } from '../dtos/chat.dtos';
import { ChatMapper } from '../mappers/chat.mapper';

export class ListConversationsUseCase {
  constructor(
    private readonly conversationRepo: IConversationRepository,
    private readonly clock: IClock,
  ) {}

  async execute(input: ListConversationsInput): Promise<ListConversationsOutput> {
    const userId = normalizeUuid(input.userId);
    const { page, limit } = normalizePagePagination(input.page, input.limit, 50);
    const nowUtc = this.clock.now();

    const { items, total, callerCoordinates } =
      await this.conversationRepo.findConversationsForUser(userId, page, limit);

    return {
      items: items.map((row) => ChatMapper.toConversationListItem(row, callerCoordinates, nowUtc)),
      pagination: buildPagePaginationMeta(page, limit, total),
    };
  }
}
