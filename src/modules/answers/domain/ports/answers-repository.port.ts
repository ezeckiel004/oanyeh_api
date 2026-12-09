import { TierRevelationLookupData } from '../entities/answer-types';

export interface IAnswersRepository {
  findTierRevelationLookup(
    journeyId: string,
    tierNumber: number,
  ): Promise<TierRevelationLookupData | null>;
}
