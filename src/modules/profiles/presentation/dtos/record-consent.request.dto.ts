import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CONSENT_TYPES, ConsentType } from '../../domain/entities/profile-types';

export class RecordConsentRequestDto {
  @ApiProperty({ enum: CONSENT_TYPES })
  @IsIn(CONSENT_TYPES, { message: 'Type de consentement invalide.' })
  consentType!: ConsentType;

  @ApiProperty({ example: '2026-11', maxLength: 32 })
  @IsString({ message: 'La version de politique est requise.' })
  @IsNotEmpty({ message: 'La version de politique ne peut pas être vide.' })
  @MaxLength(32, { message: 'La version de politique ne peut pas dépasser 32 caractères.' })
  policyVersion!: string;

  @ApiProperty({ example: true })
  @IsBoolean({ message: 'Le champ granted doit être un booléen.' })
  granted!: boolean;
}
