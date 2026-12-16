import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  FaithPreferenceType,
  MessageMediaType,
  MessageSenderType,
  RelationshipModeType,
} from '../../domain/entities/chat-types';

const RELATIONSHIP_MODES: readonly RelationshipModeType[] = ['DATING', 'FRIENDSHIP', 'BOTH'];
const FAITH_PREFERENCES: readonly FaithPreferenceType[] = ['WITH_FAITH', 'WITHOUT_FAITH'];
const MESSAGE_SENDER_TYPES: readonly MessageSenderType[] = ['USER', 'AI_COMPANION'];
const MESSAGE_MEDIA_TYPES: readonly MessageMediaType[] = ['TEXT', 'IMAGE', 'AUDIO', 'VIDEO'];

export class ChatPagePaginationMetaDto {
  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  totalPages!: number;
}

export class ChatPartnerProfileSummaryDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({ minimum: 18 })
  age!: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  city!: string | null;

  @ApiProperty({ example: 'FR' })
  countryCode!: string;

  @ApiPropertyOptional({ type: Number, minimum: 0, nullable: true })
  distanceKm!: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  bio!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  avatarUrl!: string | null;

  @ApiProperty({ enum: RELATIONSHIP_MODES })
  relationshipMode!: RelationshipModeType;

  @ApiProperty({ enum: FAITH_PREFERENCES })
  faithPreference!: FaithPreferenceType;

  @ApiProperty({ type: [String] })
  intentions!: string[];

  @ApiProperty({ type: [String] })
  values!: string[];
}

export class MessageReplyPreviewDto {
  @ApiProperty({ format: 'uuid' })
  messageId!: string;

  @ApiProperty({ format: 'uuid' })
  senderId!: string;

  @ApiProperty({ enum: MESSAGE_SENDER_TYPES })
  senderType!: MessageSenderType;

  @ApiProperty()
  body!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class MessageViewDto {
  @ApiProperty({ format: 'uuid' })
  messageId!: string;

  @ApiProperty({ format: 'uuid' })
  conversationId!: string;

  @ApiProperty({ format: 'uuid' })
  senderId!: string;

  @ApiProperty({ enum: MESSAGE_SENDER_TYPES })
  senderType!: MessageSenderType;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  replyToMessageId?: string | null;

  @ApiPropertyOptional({ type: MessageReplyPreviewDto, nullable: true })
  replyTo?: MessageReplyPreviewDto | null;

  @ApiProperty({ enum: MESSAGE_MEDIA_TYPES, default: 'TEXT' })
  mediaType!: MessageMediaType;

  @ApiPropertyOptional({ type: String, nullable: true })
  mediaUrl!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  mediaMimeType!: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  mediaSizeBytes!: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  mediaDurationMs!: number | null;

  @ApiProperty()
  body!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  readAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class ConversationListItemViewDto {
  @ApiProperty({ format: 'uuid' })
  conversationId!: string;

  @ApiProperty({ format: 'uuid' })
  matchId!: string;

  @ApiProperty()
  isReadOnly!: boolean;

  @ApiProperty()
  aiCompanionEnabled!: boolean;

  @ApiProperty()
  unreadCount!: number;

  @ApiPropertyOptional({ type: MessageViewDto, nullable: true })
  lastMessage!: MessageViewDto | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  lastMessageAt!: string | null;

  @ApiProperty({ type: ChatPartnerProfileSummaryDto })
  partner!: ChatPartnerProfileSummaryDto;
}

export class ConversationListResponseDto {
  @ApiProperty({ type: [ConversationListItemViewDto] })
  items!: ConversationListItemViewDto[];

  @ApiProperty({ type: ChatPagePaginationMetaDto })
  pagination!: ChatPagePaginationMetaDto;
}

export class MessageCursorResponseDto {
  @ApiProperty({ type: [MessageViewDto] })
  items!: MessageViewDto[];

  @ApiPropertyOptional()
  aiCompanionEnabled?: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  nextCursor!: string | null;

  @ApiProperty()
  hasMore!: boolean;
}

export class ToggleAiCompanionResponseDto {
  @ApiProperty({ format: 'uuid' })
  conversationId!: string;

  @ApiProperty()
  aiCompanionEnabled!: boolean;
}
