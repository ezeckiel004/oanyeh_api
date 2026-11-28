import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginRequestDto {
  @ApiProperty({ example: 'sarah@exemple.fr', format: 'email' })
  @IsEmail({}, { message: "L'adresse e-mail est invalide." })
  email!: string;

  @ApiProperty({ example: 'MotDePasseTresSur2026!' })
  @IsString({ message: 'Le mot de passe est requis.' })
  @IsNotEmpty({ message: 'Le mot de passe est requis.' })
  password!: string;
}
