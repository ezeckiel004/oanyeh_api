import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  FAITH_PREFERENCES,
  FaithPreference,
  JOURNEY_STATUSES,
  JourneyStatus,
  MATCH_MODES,
  MatchMode,
  QUESTION_CATEGORIES,
  QUESTION_TYPES,
  QuestionCategory,
  QuestionType,
  RELATIONSHIP_MODES,
  RelationshipMode,
  TIER_STATUSES,
  TierStatus,
} from '../../domain/entities/journey-types';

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

export class JourneyTierSummaryBadgeDto {
  @ApiProperty({ minimum: 1, maximum: 30 })
  tierNumber!: number;

  @ApiProperty({ minimum: 1, maximum: 6 })
  chapterNumber!: number;

  @ApiProperty()
  chapterTitle!: string;

  @ApiProperty()
  isAiGenerated!: boolean;

  @ApiProperty({ enum: TIER_STATUSES })
  status!: TierStatus;

  @ApiProperty({ minimum: 5 })
  questionsCount!: number;

  @ApiProperty()
  myAnsweredCount!: number;

  @ApiProperty()
  partnerAnsweredCount!: number;

  @ApiProperty()
  isRevealed!: boolean;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  unlockedAt!: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  completedAt!: string | null;
}

export class JourneyListItemViewDto {
  @ApiProperty({ format: 'uuid' })
  journeyId!: string;

  @ApiProperty({ format: 'uuid' })
  matchId!: string;

  @ApiProperty({ enum: MATCH_MODES })
  mode!: MatchMode;

  @ApiProperty({ enum: FAITH_PREFERENCES })
  faithMode!: FaithPreference;

  @ApiProperty({ enum: JOURNEY_STATUSES })
  status!: JourneyStatus;

  @ApiProperty({ minimum: 1, maximum: 30 })
  currentTierNumber!: number;

  @ApiProperty({ example: 30 })
  totalTiers!: number;

  @ApiProperty({ type: PublicPartnerProfileSummaryDto })
  partner!: PublicPartnerProfileSummaryDto;

  @ApiProperty({ format: 'date-time' })
  startedAt!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  completedAt!: string | null;
}

export class JourneyListResponseDto {
  @ApiProperty({ type: [JourneyListItemViewDto] })
  items!: JourneyListItemViewDto[];

  @ApiProperty({ type: PagePaginationMetaDto })
  pagination!: PagePaginationMetaDto;
}

export class JourneyDetailResponseDto {
  @ApiProperty({ format: 'uuid' })
  journeyId!: string;

  @ApiProperty({ format: 'uuid' })
  matchId!: string;

  @ApiProperty({ enum: MATCH_MODES })
  mode!: MatchMode;

  @ApiProperty({ enum: FAITH_PREFERENCES })
  faithMode!: FaithPreference;

  @ApiProperty({ enum: JOURNEY_STATUSES })
  status!: JourneyStatus;

  @ApiProperty({ minimum: 1, maximum: 30 })
  currentTierNumber!: number;

  @ApiProperty({ example: 30 })
  totalTiers!: number;

  @ApiProperty({ minimum: 0 })
  dailyTiersCompletedCount!: number;

  @ApiProperty({ example: 2 })
  dailyTierLimit!: number;

  @ApiProperty()
  dailyLimitReached!: boolean;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  nextTierAvailableAt!: string | null;

  @ApiProperty({ type: PublicPartnerProfileSummaryDto })
  partner!: PublicPartnerProfileSummaryDto;

  @ApiProperty({ type: [JourneyTierSummaryBadgeDto] })
  tiers!: JourneyTierSummaryBadgeDto[];

  @ApiProperty({ format: 'date-time' })
  startedAt!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  completedAt!: string | null;
}

export class QuestionOptionViewDto {
  @ApiProperty()
  optionKey!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  orderIndex!: number;
}

export class AnswerPublicViewDto {
  @ApiProperty({ format: 'uuid' })
  answerId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  selectedOptionKey!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  selectedOptionLabel!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  textResponse!: string | null;

  @ApiProperty({ format: 'date-time' })
  submittedAt!: string;
}

/**
 * R1: This DTO intentionally omits any partnerAnswer field.
 */
export class TierQuestionViewDto {
  @ApiProperty({ format: 'uuid' })
  journeyQuestionId!: string;

  @ApiProperty()
  orderIndex!: number;

  @ApiProperty({ enum: QUESTION_CATEGORIES })
  category!: QuestionCategory;

  @ApiProperty({ enum: QUESTION_TYPES })
  questionType!: QuestionType;

  @ApiProperty()
  promptText!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  helperText!: string | null;

  @ApiProperty({ type: [QuestionOptionViewDto] })
  options!: QuestionOptionViewDto[];

  @ApiPropertyOptional({ type: AnswerPublicViewDto, nullable: true })
  myAnswer!: AnswerPublicViewDto | null;

  @ApiProperty()
  partnerHasAnswered!: boolean;
}

/**
 * R1: This DTO intentionally omits any partnerAnswer field.
 */
export class TierDetailResponseDto {
  @ApiProperty({ format: 'uuid' })
  journeyId!: string;

  @ApiProperty()
  tierNumber!: number;

  @ApiProperty()
  totalTiers!: number;

  @ApiProperty({ minimum: 1, maximum: 6 })
  chapterNumber!: number;

  @ApiProperty()
  chapterTitle!: string;

  @ApiProperty()
  isAiGenerated!: boolean;

  @ApiProperty({ enum: TIER_STATUSES })
  status!: TierStatus;

  @ApiProperty()
  isRevealed!: boolean;

  @ApiProperty()
  myAnsweredCount!: number;

  @ApiProperty()
  partnerAnsweredCount!: number;

  @ApiProperty({ minimum: 5 })
  totalQuestions!: number;

  @ApiProperty()
  summaryAvailable!: boolean;

  @ApiProperty({ type: [TierQuestionViewDto] })
  questions!: TierQuestionViewDto[];
}
