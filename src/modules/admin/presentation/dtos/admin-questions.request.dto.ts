import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { QuestionCategory, QuestionStatus, QuestionType } from '../../domain/entities/admin.types';

const QUESTION_CATEGORIES: readonly QuestionCategory[] = [
  'DAILY_LIFE',
  'VALUES',
  'COMMUNICATION',
  'RELATIONSHIP_VISION',
  'FAITH_AND_MEANING',
  'FUTURE_PLANS',
  'HUMOR_AND_FUN',
  'SCENARIOS_AND_DILEMMAS',
];

const QUESTION_TYPES: readonly QuestionType[] = ['CHOICE_WITH_NOTE', 'SINGLE_CHOICE', 'OPEN_TEXT'];

const QUESTION_STATUSES: readonly QuestionStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

export class AdminQuestionOptionInputDto {
  @ApiProperty({ maxLength: 64 })
  @IsString({ message: "La clé d'option doit être une chaîne de caractères." })
  @MinLength(1, { message: "La clé d'option est requise." })
  @MaxLength(64, { message: "La clé d'option ne peut pas dépasser 64 caractères." })
  optionKey!: string;

  @ApiProperty({ maxLength: 160 })
  @IsString({ message: "Le libellé d'option doit être une chaîne de caractères." })
  @MinLength(1, { message: "Le libellé d'option est requis." })
  @MaxLength(160, { message: "Le libellé d'option ne peut pas dépasser 160 caractères." })
  label!: string;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: "L'ordre de l'option doit être un entier." })
  @Min(1, { message: "L'ordre de l'option doit être au minimum 1." })
  orderIndex!: number;
}

export class AdminQuestionVariantInputDto {
  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString({ message: 'Le texte de la question doit être une chaîne de caractères.' })
  @MinLength(5, { message: 'Le texte de la question doit contenir au moins 5 caractères.' })
  @MaxLength(500, { message: 'Le texte de la question ne peut pas dépasser 500 caractères.' })
  promptText!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 300 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: "Le texte d'aide doit être une chaîne de caractères." })
  @MaxLength(300, { message: "Le texte d'aide ne peut pas dépasser 300 caractères." })
  helperText?: string | null;

  @ApiProperty({ type: [AdminQuestionOptionInputDto] })
  @IsArray({ message: 'Les options doivent être fournies sous forme de tableau.' })
  @ValidateNested({ each: true })
  @Type(() => AdminQuestionOptionInputDto)
  options!: AdminQuestionOptionInputDto[];
}

export class AdminCreateQuestionRequestDto {
  @ApiProperty({ maxLength: 64, example: 'T2_VALUES_CORE_01' })
  @IsString({ message: 'Le code de la question doit être une chaîne de caractères.' })
  @MinLength(1, { message: 'Le code de la question est requis.' })
  @MaxLength(64, { message: 'Le code de la question ne peut pas dépasser 64 caractères.' })
  code!: string;

  @ApiProperty({ minimum: 1, maximum: 30 })
  @IsInt({ message: 'Le numéro de palier doit être un entier.' })
  @Min(1, { message: 'Le numéro de palier doit être compris entre 1 et 30.' })
  @Max(30, { message: 'Le numéro de palier doit être compris entre 1 et 30.' })
  tierNumber!: number;

  @ApiProperty({ enum: QUESTION_CATEGORIES })
  @IsIn(QUESTION_CATEGORIES, { message: 'La catégorie de question est invalide.' })
  category!: QuestionCategory;

  @ApiProperty({ enum: QUESTION_TYPES })
  @IsIn(QUESTION_TYPES, { message: 'Le type de question est invalide.' })
  questionType!: QuestionType;

  @ApiProperty({ type: AdminQuestionVariantInputDto })
  @IsDefined({ message: 'La variante WITH_FAITH est obligatoire (R3).' })
  @IsObject({ message: 'La variante WITH_FAITH doit être un objet valide.' })
  @ValidateNested()
  @Type(() => AdminQuestionVariantInputDto)
  withFaith!: AdminQuestionVariantInputDto;

  @ApiProperty({ type: AdminQuestionVariantInputDto })
  @IsDefined({ message: 'La variante WITHOUT_FAITH est obligatoire (R3).' })
  @IsObject({ message: 'La variante WITHOUT_FAITH doit être un objet valide.' })
  @ValidateNested()
  @Type(() => AdminQuestionVariantInputDto)
  withoutFaith!: AdminQuestionVariantInputDto;
}

export class AdminUpdateQuestionRequestDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 30 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsInt({ message: 'Le numéro de palier doit être un entier.' })
  @Min(1, { message: 'Le numéro de palier doit être compris entre 1 et 30.' })
  @Max(30, { message: 'Le numéro de palier doit être compris entre 1 et 30.' })
  tierNumber?: number;

  @ApiPropertyOptional({ enum: QUESTION_CATEGORIES })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsIn(QUESTION_CATEGORIES, { message: 'La catégorie de question est invalide.' })
  category?: QuestionCategory;

  @ApiPropertyOptional({ enum: QUESTION_TYPES })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsIn(QUESTION_TYPES, { message: 'Le type de question est invalide.' })
  questionType?: QuestionType;

  @ApiPropertyOptional({ type: AdminQuestionVariantInputDto })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsObject({ message: 'La variante WITH_FAITH doit être un objet valide.' })
  @ValidateNested()
  @Type(() => AdminQuestionVariantInputDto)
  withFaith?: AdminQuestionVariantInputDto;

  @ApiPropertyOptional({ type: AdminQuestionVariantInputDto })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsObject({ message: 'La variante WITHOUT_FAITH doit être un objet valide.' })
  @ValidateNested()
  @Type(() => AdminQuestionVariantInputDto)
  withoutFaith?: AdminQuestionVariantInputDto;
}

export class AdminUpdateQuestionStatusRequestDto {
  @ApiProperty({ enum: QUESTION_STATUSES })
  @IsIn(QUESTION_STATUSES, { message: 'Le statut de question est invalide.' })
  status!: QuestionStatus;
}
