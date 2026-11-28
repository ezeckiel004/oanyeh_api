import {
  AccountRole,
  AccountStatus,
  ConsentType,
  FaithPreference,
  Gender,
  RelationshipMode,
  ReportContextType,
  ReportReason,
  ReportStatus,
} from '../../domain/entities/safety.types';

export interface CreateReportInput {
  reporterId: string;
  reportedUserId: string;
  contextType: ReportContextType;
  contextId: string | null;
  reason: ReportReason;
  details: string | null;
  alsoBlock: boolean;
}

export interface CreateReportOutput {
  reportId: string;
  status: ReportStatus;
  blocked: boolean;
  createdAt: string;
}

export interface ExportMyDataInput {
  userId: string;
}

export interface AuthUserExportView {
  id: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
  emailVerified: boolean;
  phoneVerified: boolean;
  hasCompletedProfile: boolean;
  createdAt: string;
}

export interface ProfileExportView {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  hasCoordinates: boolean;
  searchRadiusKm: number | null;
  avatarUrl: string | null;
  age: number;
  gender: Gender;
  seekingGenders: Gender[];
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
  ageRangeMin: number;
  ageRangeMax: number;
  isDiscoverable: boolean;
  updatedAt: string;
}

export interface ConsentExportView {
  consentType: ConsentType;
  policyVersion: string;
  granted: boolean;
  grantedAt: string;
  revokedAt: string | null;
}

export interface OwnAnswerExportView {
  journeyId: string;
  tierNumber: number;
  promptText: string;
  selectedOptionLabel: string | null;
  textResponse: string | null;
  submittedAt: string;
}

export interface OwnMessageExportView {
  conversationId: string;
  body: string;
  createdAt: string;
}

export interface UserDataExportOutput {
  exportedAt: string;
  account: AuthUserExportView;
  profile: ProfileExportView | null;
  consents: ConsentExportView[];
  ownAnswers: OwnAnswerExportView[];
  ownMessages: OwnMessageExportView[];
}

export interface DeleteAccountInput {
  userId: string;
  currentPassword: string;
  confirmationText: string;
}
