import { MatchSummaryRecord, ParticipantProfileRecord } from '../entities/journey-types';

export interface IJourneyProfileReader {
  findParticipantState(userId: string): Promise<ParticipantProfileRecord | null>;
  findParticipantStates(userIds: readonly string[]): Promise<Map<string, ParticipantProfileRecord>>;
  findMatchById(matchId: string): Promise<MatchSummaryRecord | null>;
}
