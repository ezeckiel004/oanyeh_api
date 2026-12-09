import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SUMMARY_SOURCES,
  SUMMARY_STATUSES,
  SummarySource,
  SummaryStatus,
} from '../../domain/entities/summary-types';

export class TierSummaryResponseDto {
  @ApiProperty({ format: 'uuid' })
  journeyId!: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  tierNumber!: number;

  @ApiProperty({ enum: SUMMARY_STATUSES })
  status!: SummaryStatus;

  @ApiProperty({ enum: SUMMARY_SOURCES })
  source!: SummarySource;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Beaucoup en commun' })
  headline!: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Vous valorisez tous deux le dialogue et la considération.',
  })
  summaryText!: string | null;

  @ApiProperty({ type: [String] })
  sharedPoints!: string[];

  @ApiProperty({ type: [String], example: ['Famille', 'Finances', 'Vision à 5 ans'] })
  topicsToExplore!: string[];

  @ApiProperty({ type: [String] })
  suggestedIcebreakers!: string[];

  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    maximum: 100,
    nullable: true,
    description:
      'Indice thématique de points communs affiché à la révélation (D3 : systématiquement renseigné de 0 à 100 dès que status = READY ; null uniquement pendant PENDING/FAILED ; jamais une note morale — R5)',
  })
  convergencePercentage!: number | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  generatedAt!: string | null;
}
