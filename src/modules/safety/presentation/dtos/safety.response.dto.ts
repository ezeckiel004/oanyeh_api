import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AccountRole,
  AccountStatus,
  ConsentType,
  FaithPreference,
  Gender,
  RelationshipMode,
  ReportStatus,
} from '../../domain/entities/safety.types';

export class ReportCreatedResponseDto {
  @ApiProperty({ format: 'uuid' })
  reportId!: string;

  @ApiProperty({ enum: ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] })
  status!: ReportStatus;

  @ApiProperty()
  blocked!: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class ExportedAuthUserViewDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: ['USER', 'MODERATOR', 'ADMIN'] })
  role!: AccountRole;

  @ApiProperty({ enum: ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED'] })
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

export class ExportedProfileViewDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  displayName!: string;

  @ApiPropertyOptional({ nullable: true })
  bio!: string | null;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;

  @ApiProperty()
  countryCode!: string;

  @ApiProperty()
  hasCoordinates!: boolean;

  @ApiPropertyOptional({ nullable: true })
  searchRadiusKm!: number | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl!: string | null;

  @ApiProperty({ minimum: 18 })
  age!: number;

  @ApiProperty({ enum: ['WOMAN', 'MAN', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] })
  gender!: Gender;

  @ApiProperty({ isArray: true, enum: ['WOMAN', 'MAN', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] })
  seekingGenders!: Gender[];

  @ApiProperty({ enum: ['DATING', 'FRIENDSHIP', 'BOTH'] })
  relationshipMode!: RelationshipMode;

  @ApiProperty({ enum: ['WITH_FAITH', 'WITHOUT_FAITH'] })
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

export class ExportedConsentViewDto {
  @ApiProperty({
    enum: [
      'TERMS_OF_SERVICE',
      'PRIVACY_POLICY',
      'AGE_DECLARATION_18_PLUS',
      'SENSITIVE_DATA_FAITH_AND_VALUES',
      'AI_SUMMARY_PROCESSING',
    ],
  })
  consentType!: ConsentType;

  @ApiProperty()
  policyVersion!: string;

  @ApiProperty()
  granted!: boolean;

  @ApiProperty({ format: 'date-time' })
  grantedAt!: string;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  revokedAt!: string | null;
}

export class ExportedOwnAnswerViewDto {
  @ApiProperty({ format: 'uuid' })
  journeyId!: string;

  @ApiProperty()
  tierNumber!: number;

  @ApiProperty()
  promptText!: string;

  @ApiPropertyOptional({ nullable: true })
  selectedOptionLabel!: string | null;

  @ApiPropertyOptional({ nullable: true })
  textResponse!: string | null;

  @ApiProperty({ format: 'date-time' })
  submittedAt!: string;
}

export class ExportedOwnMessageViewDto {
  @ApiProperty({ format: 'uuid' })
  conversationId!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class UserDataExportResponseDto {
  @ApiProperty({ format: 'date-time' })
  exportedAt!: string;

  @ApiProperty({ type: ExportedAuthUserViewDto })
  account!: ExportedAuthUserViewDto;

  @ApiPropertyOptional({ type: ExportedProfileViewDto, nullable: true })
  profile!: ExportedProfileViewDto | null;

  @ApiProperty({ type: [ExportedConsentViewDto] })
  consents!: ExportedConsentViewDto[];

  @ApiProperty({ type: [ExportedOwnAnswerViewDto] })
  ownAnswers!: ExportedOwnAnswerViewDto[];

  @ApiProperty({ type: [ExportedOwnMessageViewDto] })
  ownMessages!: ExportedOwnMessageViewDto[];
}
