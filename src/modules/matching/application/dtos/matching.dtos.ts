import { PagePaginationMeta } from '../../../../shared/domain/pagination';
import {
  DecisionType,
  FaithPreference,
  LocationFilterMode,
  MatchMode,
  MatchStatus,
  RelationshipMode,
} from '../../domain/entities/matching-types';

export interface PublicPartnerProfileSummaryOutput {
  userId: string;
  displayName: string;
  age: number;
  city: string | null;
  countryCode: string;
  distanceKm: number | null;
  bio: string | null;
  avatarUrl: string | null;
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
}

export interface GetDailySuggestionsInput {
  userId: string;
  page?: number;
  limit?: number;
  locationMode?: LocationFilterMode;
  radiusKm?: number;
}

export interface DailySuggestionItemOutput {
  suggestionId: string;
  rank: number;
  reasonTags: string[];
  hasIncomingInterest: boolean;
  decided: boolean;
  profile: PublicPartnerProfileSummaryOutput;
}

export interface IncomingInterestItemOutput {
  fromUserId: string;
  mode: MatchMode;
  decidedAt: string;
  profile: PublicPartnerProfileSummaryOutput;
}

export interface IncomingInterestListOutput {
  items: IncomingInterestItemOutput[];
  total: number;
}

export interface SearchProfilesInput {
  userId: string;
  query: string;
  limit?: number;
}

export interface SearchProfileItemOutput {
  profile: PublicPartnerProfileSummaryOutput;
  hasIncomingInterest: boolean;
  incomingMode: MatchMode | null;
  alreadyDecided: boolean;
  alreadyMatched: boolean;
  matchId: string | null;
  journeyId: string | null;
  conversationId: string | null;
}

export interface SearchProfilesOutput {
  items: SearchProfileItemOutput[];
  total: number;
}

export interface DailySuggestionsOutput {
  suggestionDateUtc: string;
  dailyLimit: number;
  remainingQuota: number;
  items: DailySuggestionItemOutput[];
  pagination: PagePaginationMeta;
}

export interface SubmitDecisionInput {
  userId: string;
  targetUserId: string;
  decision: DecisionType;
  mode: MatchMode;
  fromSearch?: boolean;
}

export interface SubmitDecisionOutput {
  decision: DecisionType;
  isMutualMatch: boolean;
  matchId: string | null;
  journeyId: string | null;
  conversationId: string | null;
}

export interface ListMatchesInput {
  userId: string;
  page?: number;
  limit?: number;
}

export interface MatchItemOutput {
  matchId: string;
  journeyId: string | null;
  conversationId: string | null;
  hasPendingJourneyTurn: boolean;
  effectiveMode: MatchMode;
  status: MatchStatus;
  matchedAt: string;
  partner: PublicPartnerProfileSummaryOutput;
}

export interface MatchListOutput {
  items: MatchItemOutput[];
  pagination: PagePaginationMeta;
}

export interface UnmatchInput {
  userId: string;
  matchId: string;
}

export interface ListBlocksInput {
  userId: string;
}

export interface BlockItemOutput {
  blockedUserId: string;
  displayName: string;
  createdAt: string;
}

export interface BlockListOutput {
  items: BlockItemOutput[];
}

export interface BlockUserInput {
  blockerUserId: string;
  blockedUserId: string;
}

export interface UnblockUserInput {
  blockerUserId: string;
  blockedUserId: string;
}
