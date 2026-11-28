import { ApiProperty } from '@nestjs/swagger';
import { AccountRole, AccountStatus, VerificationChannel } from '../../domain/entities';

export class RegisterResponseDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({
    enum: ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED'],
  })
  status!: AccountStatus;

  @ApiProperty({ enum: ['EMAIL'] })
  verificationChannel!: VerificationChannel;

  @ApiProperty({ format: 'date-time' })
  verificationExpiresAt!: string;
}

export class AuthUserViewDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: ['USER', 'MODERATOR', 'ADMIN'] })
  role!: AccountRole;

  @ApiProperty({
    enum: ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED'],
  })
  status!: AccountStatus;

  @ApiProperty()
  emailVerified!: boolean;

  @ApiProperty()
  phoneVerified!: boolean;

  @ApiProperty()
  hasCompletedProfile!: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class AuthTokensResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: 900 })
  expiresInSeconds!: number;

  @ApiProperty({ type: AuthUserViewDto })
  user!: AuthUserViewDto;
}
