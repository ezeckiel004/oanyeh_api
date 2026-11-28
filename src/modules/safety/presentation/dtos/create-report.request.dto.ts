import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ReportContextType, ReportReason } from '../../domain/entities/safety.types';

const REPORT_CONTEXT_TYPES: readonly ReportContextType[] = [
  'PROFILE',
  'CHAT_MESSAGE',
  'JOURNEY_ANSWER',
];

const REPORT_REASONS: readonly ReportReason[] = [
  'HARASSMENT',
  'INAPPROPRIATE_CONTENT',
  'UNDERAGE_SUSPECTED',
  'SPAM_SCAM',
  'HATE_SPEECH',
  'OTHER',
];

export class CreateReportRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: "L'identifiant de l'utilisateur signalé doit être un UUID valide." })
  reportedUserId!: string;

  @ApiProperty({ enum: REPORT_CONTEXT_TYPES })
  @IsIn(REPORT_CONTEXT_TYPES, { message: 'Le type de contexte du signalement est invalide.' })
  contextType!: ReportContextType;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsUUID('4', { message: "L'identifiant de contexte doit être un UUID valide." })
  contextId?: string | null;

  @ApiProperty({ enum: REPORT_REASONS })
  @IsIn(REPORT_REASONS, { message: 'Le motif du signalement est invalide.' })
  reason!: ReportReason;

  @ApiPropertyOptional({ nullable: true, maxLength: 1000 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: 'Les précisions doivent être une chaîne de caractères.' })
  @MaxLength(1000, { message: 'Les précisions ne peuvent pas dépasser 1000 caractères.' })
  details?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'Le champ alsoBlock doit être un booléen.' })
  alsoBlock?: boolean;
}
