import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, Length, Matches } from 'class-validator';

export class VerifyContactRequestDto {
  @ApiProperty({ example: 'sarah@exemple.fr', format: 'email' })
  @IsEmail({}, { message: "L'adresse e-mail est invalide." })
  email!: string;

  @ApiProperty({ enum: ['EMAIL'], example: 'EMAIL' })
  @IsIn(['EMAIL'], { message: 'Le canal de vérification doit être EMAIL.' })
  channel!: 'EMAIL';

  @ApiProperty({ example: '482910', minLength: 6, maxLength: 6 })
  @IsString({ message: 'Le code de vérification est requis.' })
  @Length(6, 6, { message: 'Le code de vérification doit contenir exactement 6 chiffres.' })
  @Matches(/^\d{6}$/, {
    message: 'Le code de vérification doit contenir exactement 6 chiffres.',
  })
  code!: string;
}
