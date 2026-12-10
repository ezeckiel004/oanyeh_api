export const SUMMARY_STATUSES = ['PENDING', 'READY', 'FAILED'] as const;
export type SummaryStatus = (typeof SUMMARY_STATUSES)[number];

export const SUMMARY_SOURCES = ['AI_EXTERNAL', 'HEURISTIC_FALLBACK'] as const;
export type SummarySource = (typeof SUMMARY_SOURCES)[number];

export const FAITH_PREFERENCES = ['WITH_FAITH', 'WITHOUT_FAITH'] as const;
export type FaithPreference = (typeof FAITH_PREFERENCES)[number];

export const JOURNEY_STATUSES = ['ACTIVE', 'COMPLETED', 'UNMATCHED', 'BLOCKED'] as const;
export type JourneyStatus = (typeof JOURNEY_STATUSES)[number];

export const TIER_STATUSES = ['LOCKED', 'IN_PROGRESS', 'COMPLETED'] as const;
export type TierStatus = (typeof TIER_STATUSES)[number];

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

export interface SummaryJourneyRecord {
  id: string;
  participantAId: string;
  participantBId: string;
  faithMode: FaithPreference;
  status: JourneyStatus;
  totalTiers: number;
}

export interface SummaryTierProgressRecord {
  id: string;
  journeyId: string;
  tierNumber: number;
  status: TierStatus;
  questionsCount: number;
  completedAt: Date | null;
}

export interface TierSummaryRecord {
  id: string;
  tierProgressId: string;
  journeyId: string;
  tierNumber: number;
  status: SummaryStatus;
  source: SummarySource;
  headline: string | null;
  summaryText: string | null;
  sharedPoints: string[];
  topicsToExplore: string[];
  suggestedIcebreakers: string[];
  convergencePercentage: number | null;
  failureReason: string | null;
  generatedAt: Date | null;
}

export interface SummaryQuestionOptionRecord {
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface SummaryQuestionVariantRecord {
  faithMode: FaithPreference;
  promptText: string;
  options: SummaryQuestionOptionRecord[];
}

export interface SummaryQuestionRecord {
  journeyQuestionId: string;
  orderIndex: number;
  category: QuestionCategory;
  questionType: QuestionType;
  variants: SummaryQuestionVariantRecord[];
}

export interface SummaryAnswerRecord {
  journeyQuestionId: string;
  authorUserId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
}

export interface SummaryLookupData {
  journey: SummaryJourneyRecord;
  tier: SummaryTierProgressRecord | null;
  summary: TierSummaryRecord | null;
}

export interface SummaryGenerationSourceBundle {
  journey: SummaryJourneyRecord;
  tier: SummaryTierProgressRecord;
  summary: TierSummaryRecord | null;
  questions: SummaryQuestionRecord[];
  answers: SummaryAnswerRecord[];
  participantAConsent: boolean;
  participantBConsent: boolean;
}
