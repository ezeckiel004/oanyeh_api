import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  FAITH_PREFERENCES,
  FaithPreference,
  GENDERS,
  Gender,
  RELATIONSHIP_MODES,
  RelationshipMode,
} from '../../domain/entities/profile-types';

export class UpsertProfileRequestDto {
  @ApiProperty({ example: 'Sarah', minLength: 2, maxLength: 40 })
  @IsString({ message: 'Le prénom ou pseudo est requis.' })
  @MinLength(2, { message: 'Le prénom ou pseudo doit contenir au moins 2 caractères.' })
  @MaxLength(40, { message: 'Le prénom ou pseudo ne peut pas dépasser 40 caractères.' })
  displayName!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: 'La bio doit être une chaîne de caractères.' })
  @MaxLength(500, { message: 'La bio ne peut pas dépasser 500 caractères.' })
  bio?: string | null;

  @ApiPropertyOptional({ example: 'Lyon', nullable: true, maxLength: 80 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: 'La ville doit être une chaîne de caractères.' })
  @MaxLength(80, { message: 'La ville ne peut pas dépasser 80 caractères.' })
  city?: string | null;

  @ApiPropertyOptional({ example: 'FR', minLength: 2, maxLength: 2, default: 'FR' })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsString({ message: 'Le code pays doit être une chaîne de caractères.' })
  @Length(2, 2, { message: 'Le code pays doit contenir exactement 2 caractères.' })
  countryCode?: string;

  @ApiPropertyOptional({ nullable: true, minimum: -90, maximum: 90 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsNumber({}, { message: 'La latitude doit être un nombre valide.' })
  @Min(-90, { message: 'La latitude doit être supérieure ou égale à -90.' })
  @Max(90, { message: 'La latitude doit être inférieure ou égale à 90.' })
  latitude?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: -180, maximum: 180 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsNumber({}, { message: 'La longitude doit être un nombre valide.' })
  @Min(-180, { message: 'La longitude doit être supérieure ou égale à -180.' })
  @Max(180, { message: 'La longitude doit être inférieure ou égale à 180.' })
  longitude?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 5, maximum: 500 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsInt({ message: 'Le rayon de recherche doit être un entier.' })
  @Min(5, { message: 'Le rayon de recherche doit être au minimum de 5 km.' })
  @Max(500, { message: 'Le rayon de recherche ne peut pas dépasser 500 km.' })
  searchRadiusKm?: number | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 512 })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: "L'URL d'avatar doit être une chaîne de caractères." })
  @MaxLength(512, { message: "L'URL d'avatar ne peut pas dépasser 512 caractères." })
  avatarUrl?: string | null;

  @ApiProperty({ enum: GENDERS })
  @IsIn(GENDERS, { message: 'Le genre renseigné est invalide.' })
  gender!: Gender;

  @ApiPropertyOptional({ enum: GENDERS, isArray: true, default: [] })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsArray({ message: 'Les genres recherchés doivent être une liste.' })
  @IsIn(GENDERS, { each: true, message: 'Un des genres recherchés est invalide.' })
  seekingGenders?: Gender[];

  @ApiProperty({ enum: RELATIONSHIP_MODES })
  @IsIn(RELATIONSHIP_MODES, { message: 'Le mode de relation est invalide.' })
  relationshipMode!: RelationshipMode;

  @ApiProperty({ enum: FAITH_PREFERENCES })
  @IsIn(FAITH_PREFERENCES, { message: 'La préférence spirituelle est invalide.' })
  faithPreference!: FaithPreference;

  @ApiProperty({ type: [String], minItems: 1, maxItems: 3 })
  @IsArray({ message: 'Les intentions doivent être une liste.' })
  @ArrayMinSize(1, { message: 'Veuillez sélectionner au moins 1 intention.' })
  @ArrayMaxSize(3, { message: 'Vous pouvez sélectionner au maximum 3 intentions.' })
  @IsString({ each: true, message: 'Chaque intention doit être une chaîne de caractères.' })
  intentions!: string[];

  @ApiProperty({ type: [String], minItems: 1, maxItems: 5 })
  @IsArray({ message: 'Les valeurs doivent être une liste.' })
  @ArrayMinSize(1, { message: 'Veuillez sélectionner au moins 1 valeur.' })
  @ArrayMaxSize(5, { message: 'Vous pouvez sélectionner au maximum 5 valeurs.' })
  @IsString({ each: true, message: 'Chaque valeur doit être une chaîne de caractères.' })
  values!: string[];

  @ApiPropertyOptional({ minimum: 18, maximum: 99, default: 18 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsInt({ message: "L'âge minimum recherché doit être un entier." })
  @Min(18, { message: "L'âge minimum recherché doit être d'au moins 18 ans." })
  @Max(99, { message: "L'âge minimum recherché ne peut pas dépasser 99 ans." })
  ageRangeMin?: number;

  @ApiPropertyOptional({ minimum: 18, maximum: 99, default: 99 })
  @ValidateIf((_obj, value) => value !== undefined)
  @IsInt({ message: "L'âge maximum recherché doit être un entier." })
  @Min(18, { message: "L'âge maximum recherché doit être d'au moins 18 ans." })
  @Max(99, { message: "L'âge maximum recherché ne peut pas dépasser 99 ans." })
  ageRangeMax?: number;

  @ApiPropertyOptional({ default: true })
  @Transform(({ obj, key }) => (obj as Record<string, unknown>)[key])
  @ValidateIf((_obj, value) => value !== undefined)
  @IsBoolean({ message: 'Le champ isDiscoverable doit être un booléen.' })
  isDiscoverable?: boolean;
}
