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

export const SUMMARY_STATUSES = ['PENDING', 'READY', 'FAILED'] as const;
export type SummaryStatus = (typeof SUMMARY_STATUSES)[number];

export interface AnswerQuestionOptionRecord {
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface AnswerQuestionVariantRecord {
  id: string;
  faithMode: FaithPreference;
  promptText: string;
  helperText: string | null;
  options: AnswerQuestionOptionRecord[];
}

export interface AnswerJourneyRecord {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  faithMode: FaithPreference;
  status: JourneyStatus;
  currentTierNumber: number;
  totalTiers: number;
}

export interface AnswerTierProgressRecord {
  id: string;
  journeyId: string;
  tierNumber: number;
  status: TierStatus;
  questionsCount: number;
  unlockedAt: Date | null;
  completedAt: Date | null;
}

export interface AnswerJourneyQuestionRecord {
  id: string;
  tierProgressId: string;
  questionId: string;
  orderIndex: number;
  category: QuestionCategory;
  questionType: QuestionType;
  variants: AnswerQuestionVariantRecord[];
}

export interface JourneyAnswerRecord {
  id: string;
  journeyId: string;
  tierProgressId: string;
  journeyQuestionId: string;
  authorUserId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface AnswerParticipantFaithState {
  userId: string;
  faithPreference: FaithPreference;
  hasActiveFaithConsent: boolean;
}

export interface TierRevelationBundle {
  journey: AnswerJourneyRecord;
  tier: AnswerTierProgressRecord;
  nextTierStatus: TierStatus | null;
  nextTierUnlockedAt?: Date | null;
  questions: AnswerJourneyQuestionRecord[];
  answers: JourneyAnswerRecord[];
  participantAState: AnswerParticipantFaithState | null;
  participantBState: AnswerParticipantFaithState | null;
}

export interface TierRevelationLookupData {
  journey: AnswerJourneyRecord;
  tier: AnswerTierProgressRecord | null;
  nextTierStatus: TierStatus | null;
  nextTierUnlockedAt?: Date | null;
  questions: AnswerJourneyQuestionRecord[];
  answers: JourneyAnswerRecord[];
  participantAState: AnswerParticipantFaithState | null;
  participantBState: AnswerParticipantFaithState | null;
}
