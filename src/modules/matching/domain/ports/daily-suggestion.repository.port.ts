import { DailySuggestionRecord } from '../entities/matching-types';

export interface CreateDailySuggestionData {
  id: string;
  userId: string;
  suggestedUserId: string;
  suggestionDateUtc: Date;
  rank: number;
  reasonTags: string[];
  createdAt: Date;
}

export interface IDailySuggestionRepository {
  findForUserAndDate(userId: string, suggestionDate: Date): Promise<DailySuggestionRecord[]>;
  hasSuggestionForDate(
    userId: string,
    suggestedUserId: string,
    suggestionDate: Date,
  ): Promise<boolean>;
  createMany(suggestions: readonly CreateDailySuggestionData[]): Promise<void>;
}
