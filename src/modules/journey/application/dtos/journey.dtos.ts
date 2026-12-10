import { PagePaginationMeta } from '../../../../shared/domain/pagination';
import {
  FaithPreference,
  JourneyStatus,
  MatchMode,
  QuestionCategory,
  QuestionType,
  RelationshipMode,
  TierStatus,
} from '../../domain/entities/journey-types';

export interface InitializeJourneyInput {
  matchId: string;
}

export interface ListMyJourneysInput {
  userId: string;
  page?: number;
  limit?: number;
}

export interface GetJourneyByMatchInput {
  userId: string;
  matchId: string;
}

export interface GetJourneyDetailInput {
  userId: string;
  journeyId: string;
}

export interface GetTierDetailInput {
  userId: string;
  journeyId: string;
  tierNumber: number;
}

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

export interface JourneyTierSummaryBadgeOutput {
  tierNumber: number;
  chapterNumber: number;
  chapterTitle: string;
  isAiGenerated: boolean;
  status: TierStatus;
  questionsCount: number;
  myAnsweredCount: number;
  partnerAnsweredCount: number;
  isRevealed: boolean;
  unlockedAt: string | null;
  completedAt: string | null;
}

export interface JourneyListItemOutput {
  journeyId: string;
  matchId: string;
  mode: MatchMode;
  faithMode: FaithPreference;
  status: JourneyStatus;
  currentTierNumber: number;
  totalTiers: number;
  partner: PublicPartnerProfileSummaryOutput;
  startedAt: string;
  completedAt: string | null;
}

export interface JourneyListOutput {
  items: JourneyListItemOutput[];
  pagination: PagePaginationMeta;
}

export interface JourneyDetailOutput {
  journeyId: string;
  matchId: string;
  mode: MatchMode;
  faithMode: FaithPreference;
  status: JourneyStatus;
  currentTierNumber: number;
  totalTiers: number;
  dailyTiersCompletedCount: number;
  dailyTierLimit: number;
  dailyLimitReached: boolean;
  nextTierAvailableAt: string | null;
  partner: PublicPartnerProfileSummaryOutput;
  tiers: JourneyTierSummaryBadgeOutput[];
  startedAt: string;
  completedAt: string | null;
}

export interface QuestionOptionOutput {
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface AnswerPublicOutput {
  answerId: string;
  selectedOptionKey: string | null;
  selectedOptionLabel: string | null;
  textResponse: string | null;
  submittedAt: string;
}

/**
 * R1 invariant: TierQuestionOutput NEVER contains partnerAnswer.
 */
export interface TierQuestionOutput {
  journeyQuestionId: string;
  orderIndex: number;
  category: QuestionCategory;
  questionType: QuestionType;
  promptText: string;
  helperText: string | null;
  options: QuestionOptionOutput[];
  myAnswer: AnswerPublicOutput | null;
  partnerHasAnswered: boolean;
}

/**
 * R1 invariant: TierDetailOutput NEVER contains partnerAnswer.
 */
export interface TierDetailOutput {
  journeyId: string;
  tierNumber: number;
  totalTiers: number;
  chapterNumber: number;
  chapterTitle: string;
  isAiGenerated: boolean;
  status: TierStatus;
  isRevealed: boolean;
  myAnsweredCount: number;
  partnerAnsweredCount: number;
  totalQuestions: number;
  summaryAvailable: boolean;
  questions: TierQuestionOutput[];
}
