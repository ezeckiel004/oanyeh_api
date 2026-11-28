import { DomainEvent } from '../domain/domain-event';

export const CHAT_MESSAGE_CREATED_EVENT = 'chat.message_created';
export const CHAT_MESSAGES_READ_EVENT = 'chat.messages_read';

export interface ChatMessageCreatedPayload {
  messageId: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  clientMessageId?: string;
  createdAt: Date;
}

export class ChatMessageCreatedEvent implements DomainEvent<ChatMessageCreatedPayload> {
  readonly eventName = CHAT_MESSAGE_CREATED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: ChatMessageCreatedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}

export interface ChatMessagesReadPayload {
  conversationId: string;
  readerId: string;
  lastReadMessageId: string;
  readAt: Date;
}

export class ChatMessagesReadEvent implements DomainEvent<ChatMessagesReadPayload> {
  readonly eventName = CHAT_MESSAGES_READ_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: ChatMessagesReadPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}
