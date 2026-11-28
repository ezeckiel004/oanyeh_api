import {
  DuoJourneyRecord,
  JourneyWithTiersRecord,
  TierDetailPersistenceData,
  TierProgressCountsRecord,
} from '../entities/journey-types';

export interface IJourneyRepository {
  findById(journeyId: string): Promise<DuoJourneyRecord | null>;
  findByMatchId(matchId: string): Promise<DuoJourneyRecord | null>;
  findDetailById(journeyId: string): Promise<JourneyWithTiersRecord | null>;
  findDetailByMatchId(matchId: string): Promise<JourneyWithTiersRecord | null>;
  findJourneysForUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: DuoJourneyRecord[]; total: number }>;
  findTierProgressCounts(journeyId: string, viewerId: string): Promise<TierProgressCountsRecord[]>;
  findTierWithQuestionsAndProgress(
    journeyId: string,
    tierNumber: number,
    viewerId: string,
  ): Promise<TierDetailPersistenceData | null>;
}
