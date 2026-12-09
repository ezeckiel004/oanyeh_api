import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { JOB_NAMES, QUEUE_NAMES } from '../../../../shared/infrastructure/queues/queue-names';
import { GenerateTierSummaryUseCase } from '../../application/use-cases/generate-tier-summary.use-case';

export interface SummaryGenerateJobData {
  journeyId: string;
  tierNumber: number;
  tierProgressId: string;
  summaryId: string;
  correlationId?: string;
}

@Processor(QUEUE_NAMES.SUMMARY_GENERATION)
export class SummaryGenerationProcessor extends WorkerHost {
  constructor(
    private readonly generateTierSummaryUseCase: GenerateTierSummaryUseCase,
    private readonly logger: PiiRedactingLogger,
  ) {
    super();
  }

  async process(job: Job<SummaryGenerateJobData>): Promise<void> {
    if (job.name !== JOB_NAMES.GENERATE_TIER_SUMMARY) {
      this.logger.warn(
        {
          event: 'summary.worker.ignored_unknown_job',
          jobId: job.id ?? null,
          jobName: job.name,
        },
        SummaryGenerationProcessor.name,
      );
      return;
    }

    this.logger.log(
      {
        event: 'summary.worker.job_started',
        jobId: job.id ?? null,
        journeyId: job.data.journeyId,
        tierNumber: job.data.tierNumber,
        summaryId: job.data.summaryId,
        correlationId: job.data.correlationId ?? null,
      },
      SummaryGenerationProcessor.name,
    );

    try {
      const outcome = await this.generateTierSummaryUseCase.execute({
        journeyId: job.data.journeyId,
        tierNumber: job.data.tierNumber,
        tierProgressId: job.data.tierProgressId,
        summaryId: job.data.summaryId,
        correlationId: job.data.correlationId,
      });

      this.logger.log(
        {
          event: 'summary.worker.job_completed',
          jobId: job.id ?? null,
          journeyId: job.data.journeyId,
          tierNumber: job.data.tierNumber,
          summaryId: outcome.summary?.id ?? job.data.summaryId,
          status: outcome.summary?.status ?? 'SKIPPED',
          source: outcome.summary?.source ?? null,
          usedFallback: outcome.usedFallback,
          alreadyReady: outcome.alreadyReady,
          correlationId: job.data.correlationId ?? null,
        },
        SummaryGenerationProcessor.name,
      );
    } catch (error: unknown) {
      this.logger.error(
        {
          event: 'summary.worker.job_failed',
          jobId: job.id ?? null,
          journeyId: job.data.journeyId,
          tierNumber: job.data.tierNumber,
          summaryId: job.data.summaryId,
          correlationId: job.data.correlationId ?? null,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        SummaryGenerationProcessor.name,
      );
      throw error;
    }
  }
}
