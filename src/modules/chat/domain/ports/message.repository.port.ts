import { MessageMediaType, MessageRecord, MessageSenderType } from '../entities/chat-types';
import { CursorPosition } from '../policies/cursor-pagination.policy';

export interface CreateMessageData {
  id: string;
  conversationId: string;
  senderId: string | null;
  senderType?: MessageSenderType;
  replyToMessageId?: string | null;
  mediaType?: MessageMediaType;
  mediaKey?: string | null;
  mediaMimeType?: string | null;
  mediaSizeBytes?: number | null;
  mediaDurationMs?: number | null;
  body: string;
  createdAt: Date;
}

export interface IMessageRepository {
  findPageByCursor(
    conversationId: string,
    limit: number,
    cursor?: CursorPosition,
  ): Promise<MessageRecord[]>;

  findByIdInConversation(conversationId: string, messageId: string): Promise<MessageRecord | null>;

  create(data: CreateMessageData): Promise<MessageRecord>;

  markAsReadUpTo(
    conversationId: string,
    readerId: string,
    upToCreatedAt: Date,
    upToMessageId: string,
    readAt: Date,
  ): Promise<number>;
}
