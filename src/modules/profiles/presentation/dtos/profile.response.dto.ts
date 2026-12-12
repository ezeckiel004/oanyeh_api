import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CONSENT_TYPES,
  ConsentType,
  FAITH_PREFERENCES,
  FaithPreference,
  GENDERS,
  Gender,
  RELATIONSHIP_MODES,
  RelationshipMode,
} from '../../domain/entities/profile-types';

export class ReferenceItemDto {
  @ApiProperty()
  key!: string;

  @ApiProperty()
  label!: string;
}

export class ProfileReferenceDataResponseDto {
  @ApiProperty({ type: [ReferenceItemDto] })
  values!: ReferenceItemDto[];

  @ApiProperty({ type: [ReferenceItemDto] })
  intentions!: ReferenceItemDto[];
}

export class MyProfileResponseDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ example: 'Sarah' })
  displayName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  bio!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Lyon' })
  city!: string | null;

  @ApiProperty({ example: 'FR' })
  countryCode!: string;

  @ApiProperty()
  hasCoordinates!: boolean;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 5, maximum: 500 })
  searchRadiusKm!: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  avatarUrl!: string | null;

  @ApiProperty({ minimum: 18 })
  age!: number;

  @ApiProperty({ enum: GENDERS })
  gender!: Gender;

  @ApiProperty({ enum: GENDERS, isArray: true })
  seekingGenders!: Gender[];

  @ApiProperty({ enum: RELATIONSHIP_MODES })
  relationshipMode!: RelationshipMode;

  @ApiProperty({ enum: FAITH_PREFERENCES })
  faithPreference!: FaithPreference;

  @ApiProperty({ type: [String] })
  intentions!: string[];

  @ApiProperty({ type: [String] })
  values!: string[];

  @ApiProperty({ minimum: 18 })
  ageRangeMin!: number;

  @ApiProperty({ maximum: 99 })
  ageRangeMax!: number;

  @ApiProperty()
  isDiscoverable!: boolean;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

export class UploadAvatarResponseDto {
  @ApiProperty({ example: '/api/v1/profile/avatar/11111111-1111-4111-8111-111111111111?v=1734000000' })
  avatarUrl!: string;
}

export class UserConsentViewDto {
  @ApiProperty({ enum: CONSENT_TYPES })
  consentType!: ConsentType;

  @ApiProperty()
  policyVersion!: string;

  @ApiProperty()
  granted!: boolean;

  @ApiProperty({ format: 'date-time' })
  grantedAt!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  revokedAt!: string | null;
}

export class ConsentListResponseDto {
  @ApiProperty({ type: [UserConsentViewDto] })
  items!: UserConsentViewDto[];
}
