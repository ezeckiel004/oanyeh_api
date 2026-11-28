import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class RegisterRequestDto {
  @ApiProperty({ example: 'sarah@exemple.fr', format: 'email' })
  @IsEmail({}, { message: "L'adresse e-mail est invalide." })
  @MaxLength(320, { message: "L'adresse e-mail ne peut pas dépasser 320 caractères." })
  email!: string;

  @ApiPropertyOptional({
    example: '+33612345678',
    nullable: true,
    pattern: '^\\+[1-9]\\d{6,14}$',
  })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString({ message: 'Le numéro de téléphone doit être une chaîne de caractères.' })
  @Matches(/^\+[1-9]\d{6,14}$/, {
    message: 'Le numéro de téléphone doit être au format E.164 (ex: +33612345678).',
  })
  phoneE164?: string | null;

  @ApiProperty({ example: 'MotDePasseTresSur2026!', minLength: 10, maxLength: 128 })
  @IsString({ message: 'Le mot de passe est requis.' })
  @MinLength(10, { message: 'Le mot de passe doit contenir au moins 10 caractères.' })
  @MaxLength(128, { message: 'Le mot de passe ne peut pas dépasser 128 caractères.' })
  password!: string;

  @ApiProperty({ example: '1997-05-14', format: 'date' })
  @IsString({ message: 'La date de naissance est requise.' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La date de naissance doit être au format AAAA-MM-JJ.',
  })
  birthDate!: string;

  @ApiProperty({ example: '2026-11' })
  @IsString({ message: "La version des conditions d'utilisation est requise." })
  @IsNotEmpty({ message: "L'acceptation des conditions d'utilisation est requise." })
  @MaxLength(32)
  acceptedTermsVersion!: string;

  @ApiProperty({ example: '2026-11' })
  @IsString({ message: 'La version de la politique de confidentialité est requise.' })
  @IsNotEmpty({ message: 'L’acceptation de la politique de confidentialité est requise.' })
  @MaxLength(32)
  acceptedPrivacyVersion!: string;
}
