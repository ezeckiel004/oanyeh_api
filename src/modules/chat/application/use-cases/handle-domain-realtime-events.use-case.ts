import {
  AccountBlockedEvent,
  AccountDeletedEvent,
  AccountStatusChangedEvent,
} from '../../../../shared/events/account.events';
import {
  JourneyPartnerAnsweredEvent,
  JourneyStatusChangedEvent,
  JourneyTierRevealedEvent,
} from '../../../../shared/events/journey.events';
import { MatchCreatedEvent, MatchUnmatchedEvent } from '../../../../shared/events/matching.events';
import { SummaryReadyEvent } from '../../../../shared/events/summary.events';
import { IChatMatchContextReader } from '../../domain/ports/chat-match-context-reader.port';
import { IChatRealtimePublisher } from '../../domain/ports/chat-realtime-publisher.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';
import { PostAiCompanionMessageUseCase } from './post-ai-companion-message.use-case';

export class HandleDomainRealtimeEventsUseCase {
  constructor(
    private readonly matchContextReader: IChatMatchContextReader,
    private readonly realtimePublisher: IChatRealtimePublisher,
    private readonly postAiCompanionMessageUseCase?: PostAiCompanionMessageUseCase,
  ) {}

  async onMatchCreated(event: MatchCreatedEvent): Promise<void> {
    const matchId = normalizeUuid(event.payload.matchId);
    const context = await this.matchContextReader.findMatchRealtimeContext(matchId);

    const userLowId = normalizeUuid(event.payload.userLowId);
    const userHighId = normalizeUuid(event.payload.userHighId);
    const matchedAtIso = event.payload.matchedAt.toISOString();

    const partnerHigh = context?.partnerHigh ?? {
      userId: userHighId,
      displayName: 'Utilisateur',
      avatarUrl: null,
    };
    const partnerLow = context?.partnerLow ?? {
      userId: userLowId,
      displayName: 'Utilisateur',
      avatarUrl: null,
    };

    this.realtimePublisher.emitMatchCreated(userLowId, {
      matchId,
      journeyId: context?.journeyId ?? null,
      conversationId: context?.conversationId ?? null,
      mode: event.payload.effectiveMode,
      partner: {
        userId: partnerHigh.userId,
        displayName: partnerHigh.displayName,
        avatarUrl: partnerHigh.avatarUrl,
      },
      matchedAt: matchedAtIso,
    });

    this.realtimePublisher.emitMatchCreated(userHighId, {
      matchId,
      journeyId: context?.journeyId ?? null,
      conversationId: context?.conversationId ?? null,
      mode: event.payload.effectiveMode,
      partner: {
        userId: partnerLow.userId,
        displayName: partnerLow.displayName,
        avatarUrl: partnerLow.avatarUrl,
      },
      matchedAt: matchedAtIso,
    });

    if (this.postAiCompanionMessageUseCase && context?.conversationId) {
      const conversationId = context.conversationId;
      const companionUseCase = this.postAiCompanionMessageUseCase;
      setImmediate(() => {
        void companionUseCase.postWelcomeIfEmpty(conversationId).catch(() => undefined);
      });
    }
  }

  /**
   * R1: Explicitly allow-list only numeric progression fields — never forward answer content.
   */
  onJourneyPartnerAnswered(event: JourneyPartnerAnsweredEvent): void {
    const { payload } = event;
    this.realtimePublisher.emitPartnerAnswered(normalizeUuid(payload.partnerUserId), {
      journeyId: normalizeUuid(payload.journeyId),
      tierNumber: payload.tierNumber,
      actorAnsweredCount: payload.actorAnsweredCount,
      totalQuestions: payload.totalQuestions,
      actorCompletedTier: payload.actorCompletedTier,
      occurredAt: event.occurredAt.toISOString(),
    });
  }

  /**
   * R1: Strictly emit unlock notification without any answer payload.
   */
  onJourneyTierRevealed(event: JourneyTierRevealedEvent): void {
    const { payload } = event;
    const journeyId = normalizeUuid(payload.journeyId);

    this.realtimePublisher.emitTierRevealed(
      journeyId,
      normalizeUuid(payload.participantAId),
      normalizeUuid(payload.participantBId),
      {
        journeyId,
        tierNumber: payload.tierNumber,
        unlockedTierNumber: payload.unlockedTierNumber,
        journeyCompleted: payload.journeyCompleted,
        summaryStatus: 'PENDING',
        revealedAt: payload.revealedAt.toISOString(),
      },
    );
  }

  /**
   * R1: Strictly emit summary status readiness without summary text.
   */
  onSummaryReady(event: SummaryReadyEvent): void {
    const { payload } = event;
    const journeyId = normalizeUuid(payload.journeyId);

    this.realtimePublisher.emitSummaryReady(
      journeyId,
      normalizeUuid(payload.participantAId),
      normalizeUuid(payload.participantBId),
      {
        journeyId,
        tierNumber: payload.tierNumber,
        summaryStatus: payload.summaryStatus,
        readyAt: payload.readyAt.toISOString(),
      },
    );

    if (this.postAiCompanionMessageUseCase && payload.summaryStatus === 'READY') {
      const companionUseCase = this.postAiCompanionMessageUseCase;
      setImmediate(() => {
        void companionUseCase
          .postSummaryReflection(journeyId, payload.tierNumber)
          .catch(() => undefined);
      });
    }
  }

  onJourneyStatusChanged(event: JourneyStatusChangedEvent): void {
    const { payload } = event;
    const journeyId = normalizeUuid(payload.journeyId);

    this.realtimePublisher.emitJourneyStatusChanged(
      journeyId,
      normalizeUuid(payload.participantAId),
      normalizeUuid(payload.participantBId),
      {
        journeyId,
        status: payload.status,
        changedAt: payload.changedAt.toISOString(),
      },
    );

    if (payload.status === 'UNMATCHED' || payload.status === 'BLOCKED') {
      this.realtimePublisher.evictFromJourneyRoom(journeyId);
    }
  }

  async onMatchUnmatched(event: MatchUnmatchedEvent): Promise<void> {
    const conversationId = await this.matchContextReader.findConversationIdByMatchId(
      normalizeUuid(event.payload.matchId),
    );
    if (conversationId) {
      this.realtimePublisher.evictFromConversationRoom(normalizeUuid(conversationId));
    }
  }

  onAccountBlocked(event: AccountBlockedEvent): void {
    const blockerUserId = normalizeUuid(event.payload.blockerUserId);
    const blockedUserId = normalizeUuid(event.payload.blockedUserId);
    const changedAt = event.occurredAt.toISOString();

    for (const rawJourneyId of event.payload.affectedJourneyIds) {
      const journeyId = normalizeUuid(rawJourneyId);
      this.realtimePublisher.emitJourneyStatusChanged(journeyId, blockerUserId, blockedUserId, {
        journeyId,
        status: 'BLOCKED',
        changedAt,
      });
      this.realtimePublisher.evictFromJourneyRoom(journeyId);
    }

    for (const rawConversationId of event.payload.affectedConversationIds) {
      this.realtimePublisher.evictFromConversationRoom(normalizeUuid(rawConversationId));
    }
  }

  onAccountDeleted(event: AccountDeletedEvent): void {
    const userId = normalizeUuid(event.payload.userId);
    const changedAt = event.occurredAt.toISOString();

    for (const rawJourneyId of event.payload.affectedJourneyIds) {
      const journeyId = normalizeUuid(rawJourneyId);
      this.realtimePublisher.emitJourneyStatusChanged(journeyId, userId, userId, {
        journeyId,
        status: 'BLOCKED',
        changedAt,
      });
      this.realtimePublisher.evictFromJourneyRoom(journeyId);
    }

    for (const rawConversationId of event.payload.affectedConversationIds) {
      this.realtimePublisher.evictFromConversationRoom(normalizeUuid(rawConversationId));
    }

    this.realtimePublisher.revokeAndDisconnectUser(userId, {
      reason: 'ACCOUNT_DELETED',
      revokedAt: changedAt,
    });
  }

  onAccountStatusChanged(event: AccountStatusChangedEvent): void {
    const userId = normalizeUuid(event.payload.userId);
    const { status } = event.payload;

    if (status === 'SUSPENDED' || status === 'BANNED' || status === 'DELETED') {
      const reason =
        status === 'DELETED'
          ? 'ACCOUNT_DELETED'
          : status === 'BANNED'
            ? 'ACCOUNT_BANNED'
            : 'ACCOUNT_SUSPENDED';

      this.realtimePublisher.revokeAndDisconnectUser(userId, {
        reason,
        revokedAt: event.occurredAt.toISOString(),
      });
    }
  }
}
