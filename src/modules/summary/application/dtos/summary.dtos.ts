import {
  SummarySource,
  SummaryStatus,
  TierSummaryRecord,
} from '../../domain/entities/summary-types';

export interface GetTierSummaryInput {
  userId: string;
  journeyId: string;
  tierNumber: number;
}

export interface TierSummaryOutput {
  journeyId: string;
  tierNumber: number;
  status: SummaryStatus;
  source: SummarySource;
  headline: string | null;
  summaryText: string | null;
  sharedPoints: string[];
  topicsToExplore: string[];
  suggestedIcebreakers: string[];
  convergencePercentage: number | null;
  generatedAt: string | null;
}

export interface GenerateTierSummaryInput {
  journeyId: string;
  tierNumber: number;
  tierProgressId?: string;
  summaryId?: string;
  correlationId?: string;
}

export interface GenerateTierSummaryOutput {
  summary: TierSummaryRecord | null;
  usedFallback: boolean;
  fallbackReason: string | null;
  alreadyReady: boolean;
}
