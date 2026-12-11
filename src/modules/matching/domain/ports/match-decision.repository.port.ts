import { DecisionType, MatchDecisionRecord, MatchMode } from '../entities/matching-types';

export interface CreateMatchDecisionData {
  id: string;
  fromUserId: string;
  toUserId: string;
  decision: DecisionType;
  mode: MatchMode;
  decidedAt: Date;
}

export interface IMatchDecisionRepository {
  findDecision(fromUserId: string, toUserId: string): Promise<MatchDecisionRecord | null>;
  findDecidedTargetIds(fromUserId: string): Promise<string[]>;
  findIncomingInterestedDecisions(toUserId: string): Promise<MatchDecisionRecord[]>;
  countDecisionsInRange(
    fromUserId: string,
    startInclusive: Date,
    endExclusive: Date,
  ): Promise<number>;
  createDecision(data: CreateMatchDecisionData): Promise<MatchDecisionRecord>;
}
