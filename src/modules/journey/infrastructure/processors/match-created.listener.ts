import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { MATCH_CREATED_EVENT, MatchCreatedEvent } from '../../../../shared/events/matching.events';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { InitializeJourneyUseCase } from '../../application/use-cases/initialize-journey.use-case';

@Injectable()
export class MatchCreatedListener {
  constructor(
    private readonly initializeJourneyUseCase: InitializeJourneyUseCase,
    private readonly logger: PiiRedactingLogger,
  ) {}

  @OnEvent(MATCH_CREATED_EVENT)
  async handleMatchCreated(event: MatchCreatedEvent): Promise<void> {
    try {
      await this.initializeJourneyUseCase.execute({
        matchId: event.payload.matchId,
      });
    } catch (error) {
      this.logger.warn(
        {
          event: 'journey.initialize_on_match_failed',
          matchId: event.payload.matchId,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        MatchCreatedListener.name,
      );
    }
  }
}
