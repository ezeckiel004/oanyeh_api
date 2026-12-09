import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FaithPreferenceType, RelationshipModeType } from '../../domain/entities/chat-types';

const RELATIONSHIP_MODES: readonly RelationshipModeType[] = ['DATING', 'FRIENDSHIP', 'BOTH'];
const FAITH_PREFERENCES: readonly FaithPreferenceType[] = ['WITH_FAITH', 'WITHOUT_FAITH'];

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

export class MessageViewDto {
  @ApiProperty({ format: 'uuid' })
  messageId!: string;

  @ApiProperty({ format: 'uuid' })
  conversationId!: string;

  @ApiProperty({ format: 'uuid' })
  senderId!: string;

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

  @ApiPropertyOptional({ type: String, nullable: true })
  nextCursor!: string | null;

  @ApiProperty()
  hasMore!: boolean;
}
