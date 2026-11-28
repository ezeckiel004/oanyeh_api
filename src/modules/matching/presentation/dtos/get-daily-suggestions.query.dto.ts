import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { LOCATION_FILTER_MODES, LocationFilterMode } from '../../domain/entities/matching-types';

export class GetDailySuggestionsQueryDto {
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

  @ApiPropertyOptional({ enum: LOCATION_FILTER_MODES })
  @IsOptional()
  @IsIn(LOCATION_FILTER_MODES, { message: 'Le mode de filtrage géographique est invalide.' })
  locationMode?: LocationFilterMode;

  @ApiPropertyOptional({ minimum: 5, maximum: 500 })
  @IsOptional()
  @IsInt({ message: 'Le rayon de recherche doit être un entier.' })
  @Min(5, { message: 'Le rayon de recherche doit être au minimum de 5 km.' })
  @Max(500, { message: 'Le rayon de recherche ne peut pas dépasser 500 km.' })
  radiusKm?: number;
}
