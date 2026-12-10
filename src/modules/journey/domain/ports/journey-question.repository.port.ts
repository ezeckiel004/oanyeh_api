import { GeneratedTierQuestionSpec, PublishedQuestionRecord } from '../entities/journey-types';

export interface SaveGeneratedTierQuestionsInput {
  journeyId: string;
  tierProgressId: string;
  tierNumber: number;
  questions: GeneratedTierQuestionSpec[];
  isAiGenerated: boolean;
  generateUuid: () => string;
}

export interface IJourneyQuestionRepository {
  findPublishedQuestionsForTiers(
    tiers: readonly number[],
    limitPerTier: number,
  ): Promise<Map<number, PublishedQuestionRecord[]>>;

  saveGeneratedTierQuestions(input: SaveGeneratedTierQuestionsInput): Promise<boolean>;
}
