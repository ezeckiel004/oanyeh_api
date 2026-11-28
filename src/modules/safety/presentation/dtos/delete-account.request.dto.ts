import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class DeleteAccountRequestDto {
  @ApiProperty()
  @IsString({ message: 'Le mot de passe actuel est requis.' })
  @IsNotEmpty({ message: 'Le mot de passe actuel est requis.' })
  currentPassword!: string;

  @ApiProperty({ example: 'SUPPRIMER' })
  @IsString({ message: 'Le texte de confirmation est requis.' })
  @IsNotEmpty({ message: 'Le texte de confirmation est requis.' })
  confirmationText!: string;
}
