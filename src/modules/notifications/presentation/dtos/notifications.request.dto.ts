import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { DevicePushPlatformType } from '../../domain/entities/notification-types';

const PLATFORMS: readonly DevicePushPlatformType[] = ['ANDROID', 'IOS', 'WEB'];

export class RegisterDevicePushTokenRequestDto {
  @ApiProperty({ minLength: 20, maxLength: 4096 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le jeton FCM doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le jeton FCM est requis.' })
  @MinLength(20, { message: 'Le jeton FCM est invalide.' })
  @MaxLength(4096, { message: 'Le jeton FCM est trop long.' })
  token!: string;

  @ApiPropertyOptional({ enum: PLATFORMS, default: 'ANDROID' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(PLATFORMS, { message: 'La plateforme doit être ANDROID, IOS ou WEB.' })
  platform?: DevicePushPlatformType;
}

export class UnregisterDevicePushTokenRequestDto {
  @ApiProperty({ minLength: 20, maxLength: 4096 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le jeton FCM doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le jeton FCM est requis.' })
  @MinLength(20, { message: 'Le jeton FCM est invalide.' })
  @MaxLength(4096, { message: 'Le jeton FCM est trop long.' })
  token!: string;
}

export class RegisterDevicePushTokenResponseDto {
  @ApiProperty()
  registered!: boolean;

  @ApiProperty({ enum: PLATFORMS })
  platform!: DevicePushPlatformType;
}
