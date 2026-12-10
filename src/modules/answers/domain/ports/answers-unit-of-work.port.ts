import { TierStatus } from '../entities/answer-types';

export interface SubmitAnswerTxInput {
  journeyId: string;
  tierNumber: number;
  journeyQuestionId: string;
  authorUserId: string;
  answerId: string;
  summaryId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface SubmitAnswerTxOutcome {
  journeyId: string;
  tierProgressId: string;
  tierNumber: number;
  tierStatus: TierStatus;
  participantAId: string;
  participantBId: string;
  partnerUserId: string;
  myAnswer: {
    answerId: string;
    selectedOptionKey: string | null;
    selectedOptionLabel: string | null;
    textResponse: string | null;
    submittedAt: Date;
  };
  myAnsweredCount: number;
  totalQuestions: number;
  justRevealed: boolean;
  nextTierUnlocked: boolean;
  unlockedTierNumber: number | null;
  nextTierAvailableAt: Date | null;
  journeyCompleted: boolean;
  summaryId: string | null;
  revealedAt: Date | null;
}

export interface IAnswersUnitOfWork {
  submitAnswerInTransaction(input: SubmitAnswerTxInput): Promise<SubmitAnswerTxOutcome>;
}
