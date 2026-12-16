export const ACCOUNT_STATUSES = [
  'PENDING_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'BANNED',
  'DELETED',
] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const GENDERS = ['WOMAN', 'MAN', 'NON_BINARY', 'PREFER_NOT_TO_SAY'] as const;
export type Gender = (typeof GENDERS)[number];

export const RELATIONSHIP_MODES = ['DATING', 'FRIENDSHIP', 'BOTH'] as const;
export type RelationshipMode = (typeof RELATIONSHIP_MODES)[number];

export const FAITH_PREFERENCES = ['WITH_FAITH', 'WITHOUT_FAITH'] as const;
export type FaithPreference = (typeof FAITH_PREFERENCES)[number];

export const DECISION_TYPES = ['INTERESTED', 'PASS'] as const;
export type DecisionType = (typeof DECISION_TYPES)[number];

export const MATCH_MODES = ['DATING', 'FRIENDSHIP'] as const;
export type MatchMode = (typeof MATCH_MODES)[number];

export const MATCH_STATUSES = ['ACTIVE', 'UNMATCHED', 'BLOCKED'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const LOCATION_FILTER_MODES = ['COUNTRY', 'RADIUS'] as const;
export type LocationFilterMode = (typeof LOCATION_FILTER_MODES)[number];

export interface CandidateProfile {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  searchRadiusKm: number | null;
  avatarUrl: string | null;
  birthDate: Date;
  gender: Gender;
  seekingGenders: Gender[];
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
  ageRangeMin: number;
  ageRangeMax: number;
  isDiscoverable: boolean;
  accountStatus: AccountStatus;
}

export interface DailySuggestionRecord {
  id: string;
  userId: string;
  suggestedUserId: string;
  suggestionDateUtc: Date;
  rank: number;
  reasonTags: string[];
  createdAt: Date;
}

export interface MatchDecisionRecord {
  id: string;
  fromUserId: string;
  toUserId: string;
  decision: DecisionType;
  mode: MatchMode;
  decidedAt: Date;
}

export interface MatchRecord {
  id: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchMode;
  status: MatchStatus;
  matchedAt: Date;
  closedAt: Date | null;
  closedById: string | null;
}

export interface MatchWithDetails {
  match: MatchRecord;
  partnerProfile: CandidateProfile;
  journeyId: string | null;
  conversationId: string | null;
  hasPendingJourneyTurn: boolean;
}

export interface UserBlockRecord {
  id: string;
  blockerUserId: string;
  blockedUserId: string;
  createdAt: Date;
  blockedDisplayName?: string;
}

export interface ClosedBlockRelationsResult {
  affectedMatchIds: string[];
  affectedJourneyIds: string[];
  affectedConversationIds: string[];
}

export interface ClosedUnmatchRelationsResult {
  transitioned: boolean;
  match: MatchRecord;
  closedJourney: {
    journeyId: string;
    participantAId: string;
    participantBId: string;
  } | null;
  closedConversationId: string | null;
}
