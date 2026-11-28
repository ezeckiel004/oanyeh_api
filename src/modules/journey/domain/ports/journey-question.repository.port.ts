import { PublishedQuestionRecord } from '../entities/journey-types';

export interface IJourneyQuestionRepository {
  findPublishedQuestionsForTiers(
    tiers: readonly number[],
    limitPerTier: number,
  ): Promise<Map<number, PublishedQuestionRecord[]>>;
}
