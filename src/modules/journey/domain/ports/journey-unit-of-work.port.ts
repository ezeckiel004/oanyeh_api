import {
  DuoJourneyRecord,
  FaithPreference,
  MatchMode,
  TierStatus,
} from '../entities/journey-types';

export interface InitializeJourneyQuestionInput {
  id: string;
  questionId: string;
  orderIndex: number;
}

export interface InitializeJourneyTierInput {
  id: string;
  tierNumber: number;
  status: TierStatus;
  questionsCount: number;
  unlockedAt: Date | null;
  questions: InitializeJourneyQuestionInput[];
}

export interface InitializeJourneyPersistenceInput {
  journeyId: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  mode: MatchMode;
  faithMode: FaithPreference;
  totalTiers: number;
  startedAt: Date;
  tiers: InitializeJourneyTierInput[];
}

export interface IJourneyUnitOfWork {
  initializeJourneyForMatch(input: InitializeJourneyPersistenceInput): Promise<DuoJourneyRecord>;
}
