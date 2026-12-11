import { Inject, Injectable, Optional } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  JOURNEY_TIER_REVEALED_EVENT,
  JourneyTierRevealedEvent,
} from '../../../../shared/events/journey.events';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { RedisService } from '../../../../shared/infrastructure/redis/redis.service';
import { GenerateTierSummaryUseCase } from '../../application/use-cases/generate-tier-summary.use-case';
import { SummaryGenerationProcessor } from './summary-generation.processor';

/**
 * Fallback runner when Redis / BullMQ worker is not active (e.g. Render Free or lazyConnect).
 * Triggers summary generation asynchronously without blocking the HTTP transaction.
 */
@Injectable()
export class SummaryDomainEventListener {
  constructor(
    private readonly generateTierSummaryUseCase: GenerateTierSummaryUseCase,
    private readonly redisService: RedisService,
    private readonly logger: PiiRedactingLogger,
    @Optional()
    @Inject(SummaryGenerationProcessor)
    private readonly summaryGenerationProcessor?: SummaryGenerationProcessor | null,
  ) {}

  @OnEvent(JOURNEY_TIER_REVEALED_EVENT)
  handleTierRevealed(event: JourneyTierRevealedEvent): void {
    const client =
      typeof this.redisService?.getClient === 'function' ? this.redisService.getClient() : null;
    const hasActiveWorker =
      this.summaryGenerationProcessor !== null &&
      this.summaryGenerationProcessor !== undefined &&
      client !== null &&
      (typeof client.status !== 'string' || client.status === 'ready');
    if (hasActiveWorker) {
      return;
    }

    setImmediate(() => {
      void this.generateTierSummaryUseCase
        .execute({
          journeyId: event.payload.journeyId,
          tierNumber: event.payload.tierNumber,
          correlationId: event.correlationId,
        })
        .catch((error: unknown) => {
          this.logger.error(
            {
              event: 'summary.inline_fallback_failed',
              journeyId: event.payload.journeyId,
              tierNumber: event.payload.tierNumber,
              correlationId: event.correlationId ?? null,
              error: error instanceof Error ? error.message : 'Unknown error',
            },
            SummaryDomainEventListener.name,
          );
        });
    });
  }
}
