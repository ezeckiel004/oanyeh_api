import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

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
}

export class MarkReadRequestDto {
  @ApiProperty({ format: 'uuid' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsUUID('4', { message: "L'identifiant du dernier message lu doit être un UUID valide." })
  lastReadMessageId!: string;
}
