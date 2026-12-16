import {
  ClosedUnmatchRelationsResult,
  MatchMode,
  MatchRecord,
  MatchWithDetails,
} from '../entities/matching-types';

export interface CreateMatchWithConversationData {
  matchId: string;
  conversationId: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchMode;
  matchedAt: Date;
}

export interface IMatchRepository {
  findById(matchId: string): Promise<MatchRecord | null>;
  findByPair(userLowId: string, userHighId: string): Promise<MatchRecord | null>;
  findMatchedPartnerIds(userId: string): Promise<string[]>;
  findActiveMatchesForUser(
    userId: string,
    page: number,
    limit: number,
    nowUtc?: Date,
  ): Promise<{ items: MatchWithDetails[]; total: number }>;
  findJourneyIdByMatchId(matchId: string): Promise<string | null>;
  createMatchWithConversation(
    data: CreateMatchWithConversationData,
  ): Promise<{ match: MatchRecord; conversationId: string }>;
  unmatchAndCloseRelations(
    matchId: string,
    closedById: string,
    now: Date,
  ): Promise<ClosedUnmatchRelationsResult>;
}
