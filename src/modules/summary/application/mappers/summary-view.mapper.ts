import { TierSummaryRecord } from '../../domain/entities/summary-types';
import { TierSummaryOutput } from '../dtos/summary.dtos';

export class SummaryViewMapper {
  static toTierSummaryOutput(
    journeyId: string,
    tierNumber: number,
    summary: TierSummaryRecord | null,
  ): TierSummaryOutput {
    if (!summary) {
      return {
        journeyId,
        tierNumber,
        status: 'PENDING',
        source: 'HEURISTIC_FALLBACK',
        headline: null,
        summaryText: null,
        sharedPoints: [],
        topicsToExplore: [],
        suggestedIcebreakers: [],
        convergencePercentage: null,
        generatedAt: null,
      };
    }

    return {
      journeyId: summary.journeyId,
      tierNumber: summary.tierNumber,
      status: summary.status,
      source: summary.source,
      headline: summary.headline,
      summaryText: summary.summaryText,
      sharedPoints: [...summary.sharedPoints],
      topicsToExplore: [...summary.topicsToExplore],
      suggestedIcebreakers: [...summary.suggestedIcebreakers],
      convergencePercentage: summary.status === 'READY' ? summary.convergencePercentage : null,
      generatedAt: summary.generatedAt ? summary.generatedAt.toISOString() : null,
    };
  }
}
