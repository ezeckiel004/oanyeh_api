import {
  SummaryGenerationSourceBundle,
  SummaryLookupData,
  SummarySource,
  TierSummaryRecord,
} from '../entities/summary-types';

export interface SaveReadySummaryInput {
  summaryId: string;
  tierProgressId: string;
  journeyId: string;
  tierNumber: number;
  source: SummarySource;
  headline: string;
  summaryText: string;
  sharedPoints: string[];
  topicsToExplore: string[];
  suggestedIcebreakers: string[];
  convergencePercentage: number;
  generatedAt: Date;
}

export interface SaveFailedSummaryInput {
  summaryId: string;
  tierProgressId: string;
  journeyId: string;
  tierNumber: number;
  source: SummarySource;
  failureReason: string;
}

export interface ISummaryRepository {
  findTierSummaryLookup(journeyId: string, tierNumber: number): Promise<SummaryLookupData | null>;
  findGenerationBundle(
    journeyId: string,
    tierNumber: number,
  ): Promise<SummaryGenerationSourceBundle | null>;
  saveReadySummary(input: SaveReadySummaryInput): Promise<TierSummaryRecord>;
  saveFailedSummary(input: SaveFailedSummaryInput): Promise<TierSummaryRecord>;
}
