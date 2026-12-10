import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  JOURNEY_TIER_REVEALED_EVENT,
  JourneyTierRevealedEvent,
} from '../../../../shared/events/journey.events';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { GenerateAdaptiveTierQuestionsUseCase } from '../../application/use-cases/generate-adaptive-tier-questions.use-case';
import { MAX_TIER_NUMBER } from '../../domain/value-objects/tier-number.vo';

/**
 * Generates adaptive questions for tier k+1 right after tier k is revealed,
 * so the next batch is ready in DB (including when tier k+1 awaits UTC midnight).
 */
@Injectable()
export class JourneyTierRevealedListener {
  constructor(
    private readonly generateAdaptiveTierQuestionsUseCase: GenerateAdaptiveTierQuestionsUseCase,
    private readonly logger: PiiRedactingLogger,
  ) {}

  @OnEvent(JOURNEY_TIER_REVEALED_EVENT)
  handleTierRevealed(event: JourneyTierRevealedEvent): void {
    const nextTier = event.payload.tierNumber + 1;
    if (event.payload.journeyCompleted || nextTier > MAX_TIER_NUMBER) {
      return;
    }

    setImmediate(() => {
      void this.generateAdaptiveTierQuestionsUseCase
        .execute({
          journeyId: event.payload.journeyId,
          targetTierNumber: nextTier,
        })
        .catch((error: unknown) => {
          this.logger.error(
            {
              event: 'journey.adaptive_generation_failed',
              journeyId: event.payload.journeyId,
              targetTierNumber: nextTier,
              error: error instanceof Error ? error.message : 'Unknown error',
            },
            JourneyTierRevealedListener.name,
          );
        });
    });
  }
}
