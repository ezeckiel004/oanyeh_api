import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ModerationAction } from '../../domain/entities/admin.types';
import { ResolvableReportStatus } from '../../domain/policies/moderation-action.policy';

const RESOLVABLE_REPORT_STATUSES: readonly ResolvableReportStatus[] = [
  'IN_REVIEW',
  'RESOLVED',
  'DISMISSED',
];

const MODERATION_ACTIONS: readonly ModerationAction[] = [
  'NONE',
  'WARNING',
  'SUSPEND_USER',
  'BAN_USER',
];

export class AdminResolveReportRequestDto {
  @ApiProperty({ enum: RESOLVABLE_REPORT_STATUSES })
  @IsIn(RESOLVABLE_REPORT_STATUSES, { message: 'Le statut cible du signalement est invalide.' })
  status!: ResolvableReportStatus;

  @ApiProperty({ enum: MODERATION_ACTIONS })
  @IsIn(MODERATION_ACTIONS, { message: "L'action de modération est invalide." })
  moderationAction!: ModerationAction;

  @ApiPropertyOptional({ nullable: true, maxLength: 1000 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: 'La note de modération doit être une chaîne de caractères.' })
  @MaxLength(1000, {
    message: 'La note de modération ne peut pas dépasser 1000 caractères.',
  })
  moderatorNote?: string | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: 365 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsInt({ message: 'La durée de suspension doit être un entier.' })
  @Min(1, { message: 'La durée de suspension doit être au minimum de 1 jour.' })
  @Max(365, { message: 'La durée de suspension ne peut pas dépasser 365 jours.' })
  suspensionDays?: number | null;
}
