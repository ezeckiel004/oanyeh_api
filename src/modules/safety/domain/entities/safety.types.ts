export type AccountRole = 'USER' | 'MODERATOR' | 'ADMIN';

export type AccountStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';

export type Gender = 'WOMAN' | 'MAN' | 'NON_BINARY' | 'PREFER_NOT_TO_SAY';

export type RelationshipMode = 'DATING' | 'FRIENDSHIP' | 'BOTH';

export type FaithPreference = 'WITH_FAITH' | 'WITHOUT_FAITH';

export type ConsentType =
  | 'TERMS_OF_SERVICE'
  | 'PRIVACY_POLICY'
  | 'AGE_DECLARATION_18_PLUS'
  | 'SENSITIVE_DATA_FAITH_AND_VALUES'
  | 'AI_SUMMARY_PROCESSING';

export type TierStatus = 'LOCKED' | 'IN_PROGRESS' | 'COMPLETED';

export type ReportContextType = 'PROFILE' | 'CHAT_MESSAGE' | 'JOURNEY_ANSWER';

export type ReportReason =
  | 'HARASSMENT'
  | 'INAPPROPRIATE_CONTENT'
  | 'UNDERAGE_SUSPECTED'
  | 'SPAM_SCAM'
  | 'HATE_SPEECH'
  | 'OTHER';

export type ReportStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';

export interface ReportRecord {
  id: string;
  reporterId: string;
  reportedUserId: string;
  contextType: ReportContextType;
  contextId: string | null;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: Date;
}

export type ReportTargetContext =
  | {
      kind: 'CHAT_MESSAGE';
      messageId: string;
      senderId: string;
      participantAId: string;
      participantBId: string;
    }
  | {
      kind: 'JOURNEY_ANSWER';
      answerId: string;
      authorUserId: string;
      tierStatus: TierStatus;
      participantAId: string;
      participantBId: string;
    };

export interface BlockRelationsResult {
  affectedMatchIds: string[];
  affectedJourneyIds: string[];
  affectedConversationIds: string[];
}

export interface SafetyAccountSnapshot {
  id: string;
  email: string;
  passwordHash: string;
  birthDate: Date;
  role: AccountRole;
  status: AccountStatus;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  createdAt: Date;
  hasCompletedProfile: boolean;
}

export interface SafetyProfileSnapshot {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  hasCoordinates: boolean;
  searchRadiusKm: number | null;
  avatarUrl: string | null;
  gender: Gender;
  seekingGenders: Gender[];
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
  ageRangeMin: number;
  ageRangeMax: number;
  isDiscoverable: boolean;
  updatedAt: Date;
}

export interface SafetyConsentSnapshot {
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export interface SafetyOwnAnswerSnapshot {
  journeyId: string;
  tierNumber: number;
  promptText: string;
  selectedOptionLabel: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface SafetyOwnMessageSnapshot {
  conversationId: string;
  body: string;
  createdAt: Date;
}

export interface SafetyUserDataExportBundle {
  account: SafetyAccountSnapshot;
  profile: SafetyProfileSnapshot | null;
  consents: SafetyConsentSnapshot[];
  ownAnswers: SafetyOwnAnswerSnapshot[];
  ownMessages: SafetyOwnMessageSnapshot[];
}

export interface AnonymizedUserValues {
  email: string;
  phoneE164: null;
  passwordHash: string;
  birthDate: Date;
  status: 'DELETED';
  emailVerifiedAt: null;
  phoneVerifiedAt: null;
  suspendedUntil: null;
  deletedAt: Date;
}

export interface AnonymizedProfileValues {
  displayName: string;
  bio: null;
  city: null;
  latitude: null;
  longitude: null;
  searchRadiusKm: null;
  avatarUrl: null;
  seekingGenders: Gender[];
  intentions: string[];
  values: string[];
  isDiscoverable: false;
}
