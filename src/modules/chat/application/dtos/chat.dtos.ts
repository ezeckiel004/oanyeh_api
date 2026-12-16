import { CursorPaginationMeta, PagePaginationMeta } from '../../../../shared/domain/pagination';
import {
  AiChatPromptKind,
  FaithPreferenceType,
  MessageMediaType,
  MessageSenderType,
  RelationshipModeType,
} from '../../domain/entities/chat-types';

export interface MessageReplyPreviewOutput {
  messageId: string;
  senderId: string;
  senderType: MessageSenderType;
  body: string;
  createdAt: string;
}

export interface MessageViewOutput {
  messageId: string;
  conversationId: string;
  senderId: string;
  senderType: MessageSenderType;
  replyToMessageId?: string | null;
  replyTo?: MessageReplyPreviewOutput | null;
  mediaType: MessageMediaType;
  mediaUrl: string | null;
  mediaMimeType: string | null;
  mediaSizeBytes: number | null;
  mediaDurationMs: number | null;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface PartnerProfileSummaryOutput {
  userId: string;
  displayName: string;
  age: number;
  city: string | null;
  countryCode: string;
  distanceKm: number | null;
  bio: string | null;
  avatarUrl: string | null;
  relationshipMode: RelationshipModeType;
  faithPreference: FaithPreferenceType;
  intentions: string[];
  values: string[];
}

export interface ConversationListItemOutput {
  conversationId: string;
  matchId: string;
  isReadOnly: boolean;
  aiCompanionEnabled: boolean;
  unreadCount: number;
  lastMessage: MessageViewOutput | null;
  lastMessageAt: string | null;
  partner: PartnerProfileSummaryOutput;
}

export interface ListConversationsInput {
  userId: string;
  page?: number;
  limit?: number;
}

export interface ListConversationsOutput {
  items: ConversationListItemOutput[];
  pagination: PagePaginationMeta;
}

export interface ListMessagesInput {
  userId: string;
  conversationId: string;
  cursor?: string;
  limit?: number;
}

export interface ListMessagesOutput {
  items: MessageViewOutput[];
  aiCompanionEnabled?: boolean;
  nextCursor: string | null;
  hasMore: boolean;
}

export interface TriggerAiPromptInput {
  userId: string;
  conversationId: string;
  promptKind: AiChatPromptKind;
  userPrompt?: string | null;
}

export interface ToggleAiCompanionInput {
  userId: string;
  conversationId: string;
  enabled: boolean;
}

export interface ToggleAiCompanionOutput {
  conversationId: string;
  aiCompanionEnabled: boolean;
}

export interface SendMessageInput {
  userId: string;
  conversationId: string;
  body: string;
  clientMessageId?: string;
  replyToMessageId?: string | null;
}

export interface SendMessageOutput extends MessageViewOutput {
  clientMessageId?: string;
}

export interface SendMediaMessageInput {
  userId: string;
  conversationId: string;
  mediaType: 'IMAGE' | 'AUDIO' | 'VIDEO';
  fileBuffer: Buffer;
  mimeType: string;
  sizeBytes: number;
  originalName?: string;
  caption?: string | null;
  durationMs?: number | null;
  replyToMessageId?: string | null;
  clientMessageId?: string;
}

export interface SendMediaMessageOutput extends MessageViewOutput {
  clientMessageId?: string;
}

export interface MarkMessagesReadInput {
  userId: string;
  conversationId: string;
  lastReadMessageId: string;
}

export interface MarkMessagesReadOutput {
  conversationId: string;
  readerId: string;
  lastReadMessageId: string;
  readAt: string;
}

export interface AuthorizeConversationJoinInput {
  userId: string;
  conversationId: string;
}

export interface AuthorizeJourneySubscribeInput {
  userId: string;
  journeyId: string;
}

export type MessageCursorMetaOutput = CursorPaginationMeta;
