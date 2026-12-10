import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsUUID, Max, Min } from 'class-validator';

export class GetTierSummaryParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: "L'identifiant de parcours doit être un UUID valide." })
  journeyId!: string;

  @ApiProperty({ minimum: 1, maximum: 30, type: Number })
  @Type(() => Number)
  @IsInt({ message: 'Le numéro de palier doit être un entier compris entre 1 et 30.' })
  @Min(1, { message: 'Le numéro de palier doit être compris entre 1 et 30.' })
  @Max(30, { message: 'Le numéro de palier doit être compris entre 1 et 30.' })
  tierNumber!: number;
}
