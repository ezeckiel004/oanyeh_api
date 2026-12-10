import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  QUESTION_CATEGORIES,
  QuestionCategory,
  TIER_STATUSES,
  TierStatus,
} from '../../domain/entities/answer-types';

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
 * R1 invariant: SubmitAnswerResponseDto intentionally omits any partnerAnswer field.
 */
export class SubmitAnswerResponseDto {
  @ApiProperty({ type: AnswerPublicViewDto })
  myAnswer!: AnswerPublicViewDto;

  @ApiProperty({ minimum: 1, maximum: 30 })
  tierNumber!: number;

  @ApiProperty({ enum: TIER_STATUSES })
  tierStatus!: TierStatus;

  @ApiProperty()
  myAnsweredCount!: number;

  @ApiProperty({ minimum: 5 })
  totalQuestions!: number;

  @ApiProperty()
  justRevealed!: boolean;

  @ApiProperty()
  nextTierUnlocked!: boolean;

  @ApiPropertyOptional({ type: Number, nullable: true })
  unlockedTierNumber!: number | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  nextTierAvailableAt!: string | null;
}

export class RevealedQuestionAnswerPairDto {
  @ApiProperty({ format: 'uuid' })
  journeyQuestionId!: string;

  @ApiProperty()
  orderIndex!: number;

  @ApiProperty({ enum: QUESTION_CATEGORIES })
  category!: QuestionCategory;

  @ApiProperty()
  promptText!: string;

  @ApiProperty({ type: AnswerPublicViewDto })
  myAnswer!: AnswerPublicViewDto;

  @ApiProperty({ type: AnswerPublicViewDto })
  partnerAnswer!: AnswerPublicViewDto;
}

export class TierRevelationResponseDto {
  @ApiProperty({ format: 'uuid' })
  journeyId!: string;

  @ApiProperty({ minimum: 1, maximum: 30 })
  tierNumber!: number;

  @ApiProperty()
  totalTiers!: number;

  @ApiProperty({ format: 'date-time' })
  revealedAt!: string;

  @ApiProperty()
  nextTierUnlocked!: boolean;

  @ApiPropertyOptional({ type: Number, nullable: true })
  nextTierNumber!: number | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  nextTierAvailableAt!: string | null;

  @ApiProperty({ type: [RevealedQuestionAnswerPairDto] })
  items!: RevealedQuestionAnswerPairDto[];
}
