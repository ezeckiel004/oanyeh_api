import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class BlockUserRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: "L'identifiant de l'utilisateur à bloquer doit être un UUID valide." })
  blockedUserId!: string;
}
