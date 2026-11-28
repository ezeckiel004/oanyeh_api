import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenRequestDto {
  @ApiProperty({ description: 'Jeton de rafraîchissement courant' })
  @IsString({ message: 'Le jeton de rafraîchissement est requis.' })
  @IsNotEmpty({ message: 'Le jeton de rafraîchissement est requis.' })
  refreshToken!: string;
}
