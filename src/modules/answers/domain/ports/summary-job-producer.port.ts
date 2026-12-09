export interface GenerateTierSummaryJobPayload {
  journeyId: string;
  tierNumber: number;
  tierProgressId: string;
  summaryId: string;
  correlationId?: string;
}

export interface ISummaryJobProducer {
  enqueueGenerateTierSummary(payload: GenerateTierSummaryJobPayload): Promise<void>;
}
