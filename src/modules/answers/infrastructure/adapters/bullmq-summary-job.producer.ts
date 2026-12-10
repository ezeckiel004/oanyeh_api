import { Queue } from 'bullmq';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { JOB_NAMES } from '../../../../shared/infrastructure/queues/queue-names';
import { RedisService } from '../../../../shared/infrastructure/redis/redis.service';
import {
  GenerateTierSummaryJobPayload,
  ISummaryJobProducer,
} from '../../domain/ports/summary-job-producer.port';

export class BullMqSummaryJobProducer implements ISummaryJobProducer {
  constructor(
    private readonly summaryQueue: Queue,
    private readonly logger: PiiRedactingLogger,
    private readonly redisService?: RedisService,
  ) {
    if (this.summaryQueue && typeof this.summaryQueue.on === 'function') {
      this.summaryQueue.on('error', () => undefined);
    }
  }

  async enqueueGenerateTierSummary(payload: GenerateTierSummaryJobPayload): Promise<void> {
    const client =
      this.redisService && typeof this.redisService.getClient === 'function'
        ? this.redisService.getClient()
        : null;
    if (client && typeof client.status === 'string' && client.status !== 'ready') {
      this.logger.log(
        {
          event: 'answers.summary_job_redis_unavailable_inline_fallback',
          journeyId: payload.journeyId,
          tierNumber: payload.tierNumber,
          summaryId: payload.summaryId,
          correlationId: payload.correlationId ?? null,
        },
        BullMqSummaryJobProducer.name,
      );
      return;
    }

    const jobId = `summary__${payload.journeyId}__${payload.tierNumber}`;
    try {
      await this.summaryQueue.add(JOB_NAMES.GENERATE_TIER_SUMMARY, payload, {
        jobId,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: true,
        removeOnFail: false,
      });

      this.logger.log(
        {
          event: 'answers.summary_job_enqueued',
          journeyId: payload.journeyId,
          tierNumber: payload.tierNumber,
          summaryId: payload.summaryId,
          correlationId: payload.correlationId ?? null,
          jobId,
        },
        BullMqSummaryJobProducer.name,
      );
    } catch (error: unknown) {
      this.logger.error(
        {
          event: 'answers.summary_job_enqueue_failed',
          journeyId: payload.journeyId,
          tierNumber: payload.tierNumber,
          summaryId: payload.summaryId,
          correlationId: payload.correlationId ?? null,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        BullMqSummaryJobProducer.name,
      );
    }
  }
}
