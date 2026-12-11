import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ACCOUNT_DELETED_EVENT,
  ACCOUNT_STATUS_CHANGED_EVENT,
  AccountDeletedEvent,
  AccountStatusChangedEvent,
} from '../../../../shared/events/account.events';
import { CHAT_MESSAGE_CREATED_EVENT, ChatMessageCreatedEvent } from '../../../../shared/events/chat.events';
import {
  JOURNEY_PARTNER_ANSWERED_EVENT,
  JOURNEY_TIER_REVEALED_EVENT,
  JourneyPartnerAnsweredEvent,
  JourneyTierRevealedEvent,
} from '../../../../shared/events/journey.events';
import {
  INTEREST_RECEIVED_EVENT,
  InterestReceivedEvent,
  MATCH_CREATED_EVENT,
  MatchCreatedEvent,
} from '../../../../shared/events/matching.events';
import { SUMMARY_READY_EVENT, SummaryReadyEvent } from '../../../../shared/events/summary.events';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import { HandlePushDomainEventsUseCase } from '../../application/use-cases/handle-push-domain-events.use-case';

@Injectable()
export class NotificationsDomainEventListener {
  constructor(
    private readonly handler: HandlePushDomainEventsUseCase,
    private readonly logger: PiiRedactingLogger,
  ) {}

  @OnEvent(INTEREST_RECEIVED_EVENT)
  async handleInterestReceived(event: InterestReceivedEvent): Promise<void> {
    await this.runSafely('interest_received', () =>
      this.handler.onInterestReceived(event.payload),
    );
  }

  @OnEvent(MATCH_CREATED_EVENT)
  async handleMatchCreated(event: MatchCreatedEvent): Promise<void> {
    await this.runSafely('match_created', () => this.handler.onMatchCreated(event.payload));
  }

  @OnEvent(CHAT_MESSAGE_CREATED_EVENT)
  async handleChatMessageCreated(event: ChatMessageCreatedEvent): Promise<void> {
    await this.runSafely('chat_message_created', () =>
      this.handler.onChatMessageCreated(event.payload),
    );
  }

  @OnEvent(JOURNEY_PARTNER_ANSWERED_EVENT)
  async handleJourneyPartnerAnswered(event: JourneyPartnerAnsweredEvent): Promise<void> {
    await this.runSafely('journey_partner_answered', () =>
      this.handler.onJourneyPartnerAnswered(event.payload),
    );
  }

  @OnEvent(JOURNEY_TIER_REVEALED_EVENT)
  async handleJourneyTierRevealed(event: JourneyTierRevealedEvent): Promise<void> {
    await this.runSafely('journey_tier_revealed', () =>
      this.handler.onJourneyTierRevealed(event.payload),
    );
  }

  @OnEvent(SUMMARY_READY_EVENT)
  async handleSummaryReady(event: SummaryReadyEvent): Promise<void> {
    await this.runSafely('summary_ready', () => this.handler.onSummaryReady(event.payload));
  }

  @OnEvent(ACCOUNT_DELETED_EVENT)
  async handleAccountDeleted(event: AccountDeletedEvent): Promise<void> {
    await this.runSafely('account_deleted', () => this.handler.onAccountDeleted(event.payload));
  }

  @OnEvent(ACCOUNT_STATUS_CHANGED_EVENT)
  async handleAccountStatusChanged(event: AccountStatusChangedEvent): Promise<void> {
    await this.runSafely('account_status_changed', () =>
      this.handler.onAccountStatusChanged(event.payload),
    );
  }

  private async runSafely(eventKey: string, task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (error) {
      this.logger.warn(
        {
          event: `notifications.listener_${eventKey}_failed`,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        },
        NotificationsDomainEventListener.name,
      );
    }
  }
}
