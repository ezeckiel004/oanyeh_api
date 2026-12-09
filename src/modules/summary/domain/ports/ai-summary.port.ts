import { SummarySource } from '../entities/summary-types';
import { MinimizedAiSummaryPayload } from '../policies/ai-payload-minimizer';
import { AiGeneratedSummaryCandidate } from '../policies/non-judgmental-summary.guard';

export interface IAiSummaryPort {
  readonly source: SummarySource;
  generateSummary(payload: MinimizedAiSummaryPayload): Promise<AiGeneratedSummaryCandidate>;
}
