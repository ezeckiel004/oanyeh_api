import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsUUID } from 'class-validator';
import {
  DECISION_TYPES,
  DecisionType,
  MATCH_MODES,
  MatchMode,
} from '../../domain/entities/matching-types';

export class SubmitDecisionRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: "L'identifiant de l'utilisateur ciblé doit être un UUID valide." })
  targetUserId!: string;

  @ApiProperty({ enum: DECISION_TYPES })
  @IsIn(DECISION_TYPES, { message: 'La décision doit être INTERESTED ou PASS.' })
  decision!: DecisionType;

  @ApiProperty({ enum: MATCH_MODES })
  @IsIn(MATCH_MODES, { message: 'Le mode de rencontre doit être DATING ou FRIENDSHIP.' })
  mode!: MatchMode;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  fromSearch?: boolean;
}
