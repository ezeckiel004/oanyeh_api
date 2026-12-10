import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const PROMPT_KINDS = ['ICEBREAKER', 'FUN_QUESTION', 'JOURNEY_REFLECT', 'CUSTOM'] as const;
export type TriggerAiPromptKindDto = (typeof PROMPT_KINDS)[number];

export class ListConversationsQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @IsInt({ message: 'Le numéro de page doit être un entier.' })
  @Min(1, { message: 'Le numéro de page doit être supérieur ou égal à 1.' })
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @IsInt({ message: 'La limite par page doit être un entier.' })
  @Min(1, { message: 'La limite par page doit être au minimum de 1.' })
  @Max(50, { message: 'La limite par page ne peut pas dépasser 50.' })
  limit?: number;
}

export class ListMessagesQueryDto {
  @ApiPropertyOptional({ description: 'Curseur opaque du dernier message reçu' })
  @IsOptional()
  @IsString({ message: 'Le curseur doit être une chaîne de caractères.' })
  @MaxLength(512, { message: 'Le curseur est trop long.' })
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 30 })
  @IsOptional()
  @IsInt({ message: 'La limite doit être un entier.' })
  @Min(1, { message: 'La limite doit être au minimum de 1.' })
  @Max(100, { message: 'La limite ne peut pas dépasser 100.' })
  limit?: number;
}

export class SendMessageRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le message doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le message ne peut pas être vide.' })
  @MinLength(1, { message: 'Le message doit contenir au moins 1 caractère.' })
  @MaxLength(2000, { message: 'Le message ne peut pas dépasser 2000 caractères.' })
  body!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsUUID('4', { message: "L'identifiant du message cité doit être un UUID valide." })
  replyToMessageId?: string | null;
}

export class MarkReadRequestDto {
  @ApiProperty({ format: 'uuid' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsUUID('4', { message: "L'identifiant du dernier message lu doit être un UUID valide." })
  lastReadMessageId!: string;
}

export class TriggerAiPromptRequestDto {
  @ApiProperty({ enum: PROMPT_KINDS })
  @IsIn(PROMPT_KINDS, { message: "Le type de suggestion IA demandé est invalide." })
  promptKind!: TriggerAiPromptKindDto;

  @ApiPropertyOptional({ nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: 'La consigne doit être une chaîne de caractères.' })
  @MaxLength(500, { message: 'La consigne ne peut pas dépasser 500 caractères.' })
  userPrompt?: string | null;
}

export class ToggleAiCompanionRequestDto {
  @ApiProperty()
  @IsBoolean({ message: 'Le paramètre enabled doit être un booléen.' })
  enabled!: boolean;
}
