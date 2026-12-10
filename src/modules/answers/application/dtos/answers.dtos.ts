import { QuestionCategory, TierStatus } from '../../domain/entities/answer-types';

export interface SubmitAnswerInput {
  userId: string;
  journeyId: string;
  tierNumber: number;
  journeyQuestionId: string;
  selectedOptionKey?: string | null;
  textResponse?: string | null;
  correlationId?: string;
}

export interface GetTierRevelationInput {
  userId: string;
  journeyId: string;
  tierNumber: number;
}

export interface AnswerPublicOutput {
  answerId: string;
  selectedOptionKey: string | null;
  selectedOptionLabel: string | null;
  textResponse: string | null;
  submittedAt: string;
}

/**
 * R1 invariant: SubmitAnswerOutput NEVER includes partnerAnswer.
 */
export interface SubmitAnswerOutput {
  myAnswer: AnswerPublicOutput;
  tierNumber: number;
  tierStatus: TierStatus;
  myAnsweredCount: number;
  totalQuestions: number;
  justRevealed: boolean;
  nextTierUnlocked: boolean;
  unlockedTierNumber: number | null;
  nextTierAvailableAt: string | null;
}

export interface RevealedQuestionAnswerPairOutput {
  journeyQuestionId: string;
  orderIndex: number;
  category: QuestionCategory;
  promptText: string;
  myAnswer: AnswerPublicOutput;
  partnerAnswer: AnswerPublicOutput;
}

export interface TierRevelationOutput {
  journeyId: string;
  tierNumber: number;
  totalTiers: number;
  revealedAt: string;
  nextTierUnlocked: boolean;
  nextTierNumber: number | null;
  nextTierAvailableAt: string | null;
  items: RevealedQuestionAnswerPairOutput[];
}
