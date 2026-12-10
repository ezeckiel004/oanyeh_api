export const MATCH_MODES = ['DATING', 'FRIENDSHIP'] as const;
export type MatchMode = (typeof MATCH_MODES)[number];

export const RELATIONSHIP_MODES = ['DATING', 'FRIENDSHIP', 'BOTH'] as const;
export type RelationshipMode = (typeof RELATIONSHIP_MODES)[number];

export const FAITH_PREFERENCES = ['WITH_FAITH', 'WITHOUT_FAITH'] as const;
export type FaithPreference = (typeof FAITH_PREFERENCES)[number];

export const JOURNEY_STATUSES = ['ACTIVE', 'COMPLETED', 'UNMATCHED', 'BLOCKED'] as const;
export type JourneyStatus = (typeof JOURNEY_STATUSES)[number];

export const TIER_STATUSES = ['LOCKED', 'IN_PROGRESS', 'COMPLETED'] as const;
export type TierStatus = (typeof TIER_STATUSES)[number];

export const MATCH_STATUSES = ['ACTIVE', 'UNMATCHED', 'BLOCKED'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const QUESTION_CATEGORIES = [
  'DAILY_LIFE',
  'VALUES',
  'COMMUNICATION',
  'RELATIONSHIP_VISION',
  'FAITH_AND_MEANING',
  'FUTURE_PLANS',
  'HUMOR_AND_FUN',
  'SCENARIOS_AND_DILEMMAS',
] as const;
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const QUESTION_TYPES = ['CHOICE_WITH_NOTE', 'SINGLE_CHOICE', 'OPEN_TEXT'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const SUMMARY_STATUSES = ['PENDING', 'READY', 'FAILED'] as const;
export type SummaryStatus = (typeof SUMMARY_STATUSES)[number];

export interface ParticipantProfileRecord {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  avatarUrl: string | null;
  birthDate: Date;
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
  hasActiveFaithConsent: boolean;
}

export interface MatchSummaryRecord {
  id: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchMode;
  status: MatchStatus;
  matchedAt: Date;
}

export interface QuestionOptionRecord {
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface QuestionVariantRecord {
  id: string;
  faithMode: FaithPreference;
  promptText: string;
  helperText: string | null;
  options: QuestionOptionRecord[];
}

export interface PublishedQuestionRecord {
  id: string;
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  variants: QuestionVariantRecord[];
}

export interface DuoJourneyRecord {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  mode: MatchMode;
  faithMode: FaithPreference;
  status: JourneyStatus;
  currentTierNumber: number;
  totalTiers: number;
  startedAt: Date;
  completedAt: Date | null;
  updatedAt: Date;
}

export interface JourneyTierProgressRecord {
  id: string;
  journeyId: string;
  tierNumber: number;
  status: TierStatus;
  questionsCount: number;
  isAiGenerated?: boolean;
  unlockedAt: Date | null;
  completedAt: Date | null;
}

export interface AdaptiveQuestionHistoryPair {
  category: QuestionCategory;
  promptText: string;
  participantAAnswer: string;
  participantBAnswer: string;
}

export interface AdaptivePreviousTierSummary {
  tierNumber: number;
  summaryText: string | null;
  pairs: AdaptiveQuestionHistoryPair[];
}

export interface GeneratedQuestionOptionSpec {
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface GeneratedQuestionVariantSpec {
  promptText: string;
  helperText: string | null;
  options: GeneratedQuestionOptionSpec[];
}

export interface GeneratedTierQuestionSpec {
  code: string;
  category: QuestionCategory;
  questionType: QuestionType;
  withFaith: GeneratedQuestionVariantSpec;
  withoutFaith: GeneratedQuestionVariantSpec;
}

export interface JourneyQuestionRecord {
  id: string;
  tierProgressId: string;
  questionId: string;
  orderIndex: number;
  category: QuestionCategory;
  questionType: QuestionType;
  variants: QuestionVariantRecord[];
}

export interface OwnJourneyAnswerRecord {
  id: string;
  journeyQuestionId: string;
  authorUserId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface JourneyWithTiersRecord {
  journey: DuoJourneyRecord;
  tiers: JourneyTierProgressRecord[];
}

export interface TierProgressCountsRecord {
  tierNumber: number;
  myAnsweredCount: number;
  partnerAnsweredCount: number;
}

export interface TierDetailPersistenceData {
  journey: DuoJourneyRecord;
  tier: JourneyTierProgressRecord | null;
  questions: JourneyQuestionRecord[];
  viewerAnswers: OwnJourneyAnswerRecord[];
  partnerAnsweredQuestionIds: Set<string>;
  summaryStatus: SummaryStatus | null;
}
