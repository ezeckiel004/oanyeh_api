import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class SubmitAnswerRequestDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 64 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: "La clé d'option sélectionnée doit être une chaîne de caractères." })
  @MaxLength(64, { message: "La clé d'option sélectionnée ne peut pas dépasser 64 caractères." })
  selectedOptionKey?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 600 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: 'La réponse libre doit être une chaîne de caractères.' })
  @MaxLength(600, { message: 'La réponse libre ne peut pas dépasser 600 caractères.' })
  textResponse?: string | null;
}
