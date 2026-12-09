import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ACCOUNT_BLOCKED_EVENT,
  ACCOUNT_DELETED_EVENT,
  ACCOUNT_STATUS_CHANGED_EVENT,
  AccountBlockedEvent,
  AccountDeletedEvent,
  AccountStatusChangedEvent,
} from '../../../../shared/events/account.events';
import {
  JOURNEY_PARTNER_ANSWERED_EVENT,
  JOURNEY_STATUS_CHANGED_EVENT,
  JOURNEY_TIER_REVEALED_EVENT,
  JourneyPartnerAnsweredEvent,
  JourneyStatusChangedEvent,
  JourneyTierRevealedEvent,
} from '../../../../shared/events/journey.events';
import {
  MATCH_CREATED_EVENT,
  MATCH_UNMATCHED_EVENT,
  MatchCreatedEvent,
  MatchUnmatchedEvent,
} from '../../../../shared/events/matching.events';
import { SUMMARY_READY_EVENT, SummaryReadyEvent } from '../../../../shared/events/summary.events';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { HandleDomainRealtimeEventsUseCase } from '../../application/use-cases/handle-domain-realtime-events.use-case';

@Injectable()
export class ChatDomainEventListener {
  constructor(
    private readonly handler: HandleDomainRealtimeEventsUseCase,
    private readonly logger: PiiRedactingLogger,
  ) {}

  @OnEvent(MATCH_CREATED_EVENT)
  async handleMatchCreated(event: MatchCreatedEvent): Promise<void> {
    try {
      await this.handler.onMatchCreated(event);
    } catch (error) {
      this.logger.error(
        { event: 'chat.listener.match_created_failed', matchId: event.payload.matchId, error },
        ChatDomainEventListener.name,
      );
    }
  }

  @OnEvent(JOURNEY_PARTNER_ANSWERED_EVENT)
  handleJourneyPartnerAnswered(event: JourneyPartnerAnsweredEvent): void {
    this.handler.onJourneyPartnerAnswered(event);
  }

  @OnEvent(JOURNEY_TIER_REVEALED_EVENT)
  handleJourneyTierRevealed(event: JourneyTierRevealedEvent): void {
    this.handler.onJourneyTierRevealed(event);
  }

  @OnEvent(SUMMARY_READY_EVENT)
  handleSummaryReady(event: SummaryReadyEvent): void {
    this.handler.onSummaryReady(event);
  }

  @OnEvent(JOURNEY_STATUS_CHANGED_EVENT)
  handleJourneyStatusChanged(event: JourneyStatusChangedEvent): void {
    this.handler.onJourneyStatusChanged(event);
  }

  @OnEvent(MATCH_UNMATCHED_EVENT)
  async handleMatchUnmatched(event: MatchUnmatchedEvent): Promise<void> {
    try {
      await this.handler.onMatchUnmatched(event);
    } catch (error) {
      this.logger.error(
        { event: 'chat.listener.match_unmatched_failed', matchId: event.payload.matchId, error },
        ChatDomainEventListener.name,
      );
    }
  }

  @OnEvent(ACCOUNT_BLOCKED_EVENT)
  handleAccountBlocked(event: AccountBlockedEvent): void {
    this.handler.onAccountBlocked(event);
  }

  @OnEvent(ACCOUNT_DELETED_EVENT)
  handleAccountDeleted(event: AccountDeletedEvent): void {
    this.handler.onAccountDeleted(event);
  }

  @OnEvent(ACCOUNT_STATUS_CHANGED_EVENT)
  handleAccountStatusChanged(event: AccountStatusChangedEvent): void {
    this.handler.onAccountStatusChanged(event);
  }
}
