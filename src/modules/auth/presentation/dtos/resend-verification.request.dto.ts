import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn } from 'class-validator';

export class ResendVerificationRequestDto {
  @ApiProperty({ example: 'sarah@exemple.fr', format: 'email' })
  @IsEmail({}, { message: "L'adresse e-mail est invalide." })
  email!: string;

  @ApiProperty({ enum: ['EMAIL'], example: 'EMAIL' })
  @IsIn(['EMAIL'], { message: 'Le canal de vérification doit être EMAIL.' })
  channel!: 'EMAIL';
}
