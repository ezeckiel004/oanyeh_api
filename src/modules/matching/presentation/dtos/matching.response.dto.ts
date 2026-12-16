import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DECISION_TYPES,
  DecisionType,
  FAITH_PREFERENCES,
  FaithPreference,
  MATCH_MODES,
  MATCH_STATUSES,
  MatchMode,
  MatchStatus,
  RELATIONSHIP_MODES,
  RelationshipMode,
} from '../../domain/entities/matching-types';

export class PagePaginationMetaDto {
  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  totalPages!: number;
}

export class PublicPartnerProfileSummaryDto {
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
  relationshipMode!: RelationshipMode;

  @ApiProperty({ enum: FAITH_PREFERENCES })
  faithPreference!: FaithPreference;

  @ApiProperty({ type: [String] })
  intentions!: string[];

  @ApiProperty({ type: [String] })
  values!: string[];
}

export class DailySuggestionItemDto {
  @ApiProperty({ format: 'uuid' })
  suggestionId!: string;

  @ApiProperty()
  rank!: number;

  @ApiProperty({ type: [String] })
  reasonTags!: string[];

  @ApiProperty({ example: false })
  hasIncomingInterest!: boolean;

  @ApiProperty()
  decided!: boolean;

  @ApiProperty({ type: PublicPartnerProfileSummaryDto })
  profile!: PublicPartnerProfileSummaryDto;
}

export class IncomingInterestItemViewDto {
  @ApiProperty({ format: 'uuid' })
  fromUserId!: string;

  @ApiProperty({ enum: MATCH_MODES })
  mode!: MatchMode;

  @ApiProperty({ format: 'date-time' })
  decidedAt!: string;

  @ApiProperty({ type: PublicPartnerProfileSummaryDto })
  profile!: PublicPartnerProfileSummaryDto;
}

export class IncomingInterestListResponseDto {
  @ApiProperty({ type: [IncomingInterestItemViewDto] })
  items!: IncomingInterestItemViewDto[];

  @ApiProperty()
  total!: number;
}

export class SearchProfileItemViewDto {
  @ApiProperty({ type: PublicPartnerProfileSummaryDto })
  profile!: PublicPartnerProfileSummaryDto;

  @ApiProperty()
  hasIncomingInterest!: boolean;

  @ApiPropertyOptional({ enum: MATCH_MODES, nullable: true })
  incomingMode!: MatchMode | null;

  @ApiProperty()
  alreadyDecided!: boolean;

  @ApiProperty()
  alreadyMatched!: boolean;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  matchId!: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  journeyId!: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  conversationId!: string | null;
}

export class SearchProfilesResponseDto {
  @ApiProperty({ type: [SearchProfileItemViewDto] })
  items!: SearchProfileItemViewDto[];

  @ApiProperty()
  total!: number;
}

export class DailySuggestionsResponseDto {
  @ApiProperty({ format: 'date' })
  suggestionDateUtc!: string;

  @ApiProperty({ example: 5 })
  dailyLimit!: number;

  @ApiProperty()
  remainingQuota!: number;

  @ApiProperty({ type: [DailySuggestionItemDto] })
  items!: DailySuggestionItemDto[];

  @ApiProperty({ type: PagePaginationMetaDto })
  pagination!: PagePaginationMetaDto;
}

export class SubmitDecisionResponseDto {
  @ApiProperty({ enum: DECISION_TYPES })
  decision!: DecisionType;

  @ApiProperty()
  isMutualMatch!: boolean;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  matchId!: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  journeyId!: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  conversationId!: string | null;
}

export class MatchItemViewDto {
  @ApiProperty({ format: 'uuid' })
  matchId!: string;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  journeyId!: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  conversationId!: string | null;

  @ApiProperty()
  hasPendingJourneyTurn!: boolean;

  @ApiProperty({ enum: MATCH_MODES })
  effectiveMode!: MatchMode;

  @ApiProperty({ enum: MATCH_STATUSES })
  status!: MatchStatus;

  @ApiProperty({ format: 'date-time' })
  matchedAt!: string;

  @ApiProperty({ type: PublicPartnerProfileSummaryDto })
  partner!: PublicPartnerProfileSummaryDto;
}

export class MatchListResponseDto {
  @ApiProperty({ type: [MatchItemViewDto] })
  items!: MatchItemViewDto[];

  @ApiProperty({ type: PagePaginationMetaDto })
  pagination!: PagePaginationMetaDto;
}

export class BlockItemViewDto {
  @ApiProperty({ format: 'uuid' })
  blockedUserId!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class BlockListResponseDto {
  @ApiProperty({ type: [BlockItemViewDto] })
  items!: BlockItemViewDto[];
}
