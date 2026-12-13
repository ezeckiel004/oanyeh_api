export interface PendingJourneyTurnCandidate {
  journeyId: string;
  tierProgressId: string;
  tierNumber: number;
  questionsCount: number;
  unlockedAt: Date;
  waitingUserId: string;
  waitingUserAnsweredCount: number;
  partnerUserId: string;
  partnerDisplayName: string | null;
  partnerAnsweredCount: number;
  partnerCompletedTier: boolean;
  partnerLastAnsweredAt: Date | null;
  completedTiersTodayUtc: number;
}

export interface IJourneyTurnReminderReader {
  findPendingTurnCandidates(nowUtc: Date): Promise<PendingJourneyTurnCandidate[]>;
}
