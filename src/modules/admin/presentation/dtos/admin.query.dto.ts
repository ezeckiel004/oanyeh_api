import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { QuestionStatus, ReportStatus } from '../../domain/entities/admin.types';

const QUESTION_STATUSES: readonly QuestionStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
const REPORT_STATUSES: readonly ReportStatus[] = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'];

export class AdminQuestionsQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le numéro de page doit être un entier.' })
  @Min(1, { message: 'Le numéro de page doit être supérieur ou égal à 1.' })
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La limite par page doit être un entier.' })
  @Min(1, { message: 'La limite par page doit être au minimum de 1.' })
  @Max(50, { message: 'La limite par page ne peut pas dépasser 50.' })
  limit?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le numéro de palier doit être un entier.' })
  @Min(1, { message: 'Le numéro de palier doit être compris entre 1 et 30.' })
  @Max(30, { message: 'Le numéro de palier doit être compris entre 1 et 30.' })
  tierNumber?: number;

  @ApiPropertyOptional({ enum: QUESTION_STATUSES })
  @IsOptional()
  @IsIn(QUESTION_STATUSES, { message: 'Le statut de question est invalide.' })
  status?: QuestionStatus;
}

export class AdminReportsQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le numéro de page doit être un entier.' })
  @Min(1, { message: 'Le numéro de page doit être supérieur ou égal à 1.' })
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La limite par page doit être un entier.' })
  @Min(1, { message: 'La limite par page doit être au minimum de 1.' })
  @Max(50, { message: 'La limite par page ne peut pas dépasser 50.' })
  limit?: number;

  @ApiPropertyOptional({ enum: REPORT_STATUSES })
  @IsOptional()
  @IsIn(REPORT_STATUSES, { message: 'Le statut de signalement est invalide.' })
  status?: ReportStatus;
}
