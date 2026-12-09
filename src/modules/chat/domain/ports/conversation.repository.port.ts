import {
  ConversationAccessContext,
  ConversationListRow,
  CoordinatesSnapshot,
} from '../entities/chat-types';

export interface IConversationRepository {
  findConversationsForUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{
    items: ConversationListRow[];
    total: number;
    callerCoordinates: CoordinatesSnapshot | null;
  }>;

  findAccessContext(conversationId: string): Promise<ConversationAccessContext | null>;

  updateLastMessageAt(conversationId: string, lastMessageAt: Date): Promise<void>;
}
