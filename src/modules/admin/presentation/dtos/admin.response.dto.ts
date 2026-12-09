import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ModerationAction,
  QuestionCategory,
  QuestionStatus,
  QuestionType,
  ReportContextType,
  ReportReason,
  ReportStatus,
} from '../../domain/entities/admin.types';

export class AdminPaginationMetaDto {
  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  totalPages!: number;
}

export class AdminQuestionOptionViewDto {
  @ApiProperty()
  optionKey!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  orderIndex!: number;
}

export class AdminQuestionVariantViewDto {
  @ApiProperty()
  promptText!: string;

  @ApiPropertyOptional({ nullable: true })
  helperText!: string | null;

  @ApiProperty({ type: [AdminQuestionOptionViewDto] })
  options!: AdminQuestionOptionViewDto[];
}

export class AdminQuestionViewDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  tierNumber!: number;

  @ApiProperty({
    enum: [
      'DAILY_LIFE',
      'VALUES',
      'COMMUNICATION',
      'RELATIONSHIP_VISION',
      'FAITH_AND_MEANING',
      'FUTURE_PLANS',
    ],
  })
  category!: QuestionCategory;

  @ApiProperty({ enum: ['CHOICE_WITH_NOTE', 'SINGLE_CHOICE', 'OPEN_TEXT'] })
  questionType!: QuestionType;

  @ApiProperty({ enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] })
  status!: QuestionStatus;

  @ApiProperty({ type: AdminQuestionVariantViewDto })
  withFaith!: AdminQuestionVariantViewDto;

  @ApiProperty({ type: AdminQuestionVariantViewDto })
  withoutFaith!: AdminQuestionVariantViewDto;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

export class AdminQuestionListResponseDto {
  @ApiProperty({ type: [AdminQuestionViewDto] })
  items!: AdminQuestionViewDto[];

  @ApiProperty({ type: AdminPaginationMetaDto })
  pagination!: AdminPaginationMetaDto;
}

export class AdminReportSummaryViewDto {
  @ApiProperty({ format: 'uuid' })
  reportId!: string;

  @ApiProperty({ enum: ['PROFILE', 'CHAT_MESSAGE', 'JOURNEY_ANSWER'] })
  contextType!: ReportContextType;

  @ApiProperty({
    enum: [
      'HARASSMENT',
      'INAPPROPRIATE_CONTENT',
      'UNDERAGE_SUSPECTED',
      'SPAM_SCAM',
      'HATE_SPEECH',
      'OTHER',
    ],
  })
  reason!: ReportReason;

  @ApiProperty({ enum: ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] })
  status!: ReportStatus;

  @ApiProperty({ format: 'uuid' })
  reportedUserId!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class AdminReportListResponseDto {
  @ApiProperty({ type: [AdminReportSummaryViewDto] })
  items!: AdminReportSummaryViewDto[];

  @ApiProperty({ type: AdminPaginationMetaDto })
  pagination!: AdminPaginationMetaDto;
}

export class AdminReportDetailResponseDto {
  @ApiProperty({ format: 'uuid' })
  reportId!: string;

  @ApiProperty({ format: 'uuid' })
  reporterId!: string;

  @ApiProperty({ format: 'uuid' })
  reportedUserId!: string;

  @ApiProperty({ enum: ['PROFILE', 'CHAT_MESSAGE', 'JOURNEY_ANSWER'] })
  contextType!: ReportContextType;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  contextId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  reportedSnippet!: string | null;

  @ApiProperty({
    enum: [
      'HARASSMENT',
      'INAPPROPRIATE_CONTENT',
      'UNDERAGE_SUSPECTED',
      'SPAM_SCAM',
      'HATE_SPEECH',
      'OTHER',
    ],
  })
  reason!: ReportReason;

  @ApiPropertyOptional({ nullable: true })
  details!: string | null;

  @ApiProperty({ enum: ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] })
  status!: ReportStatus;

  @ApiPropertyOptional({
    enum: ['NONE', 'WARNING', 'SUSPEND_USER', 'BAN_USER'],
    nullable: true,
  })
  moderationAction!: ModerationAction | null;

  @ApiPropertyOptional({ nullable: true })
  moderatorNote!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  resolvedAt!: string | null;
}
