import { DomainEvent } from '../domain/domain-event';

export const JOURNEY_PARTNER_ANSWERED_EVENT = 'journey.partner_answered';
export const JOURNEY_TIER_REVEALED_EVENT = 'journey.tier_revealed';
export const JOURNEY_STATUS_CHANGED_EVENT = 'journey.status_changed';

/**
 * R1 invariant: this event NEVER carries answer content (selectedOptionKey or textResponse).
 */
export interface JourneyPartnerAnsweredPayload {
  journeyId: string;
  tierNumber: number;
  actorUserId: string;
  partnerUserId: string;
  actorAnsweredCount: number;
  totalQuestions: number;
  actorCompletedTier: boolean;
}

export class JourneyPartnerAnsweredEvent implements DomainEvent<JourneyPartnerAnsweredPayload> {
  readonly eventName = JOURNEY_PARTNER_ANSWERED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: JourneyPartnerAnsweredPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}

/**
 * R1 invariant: signals tier completion and next-tier unlock without exposing answer text.
 */
export interface JourneyTierRevealedPayload {
  journeyId: string;
  tierNumber: number;
  participantAId: string;
  participantBId: string;
  unlockedTierNumber: number | null;
  journeyCompleted: boolean;
  revealedAt: Date;
}

export class JourneyTierRevealedEvent implements DomainEvent<JourneyTierRevealedPayload> {
  readonly eventName = JOURNEY_TIER_REVEALED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: JourneyTierRevealedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}

export interface JourneyStatusChangedPayload {
  journeyId: string;
  participantAId: string;
  participantBId: string;
  status: 'UNMATCHED' | 'BLOCKED' | 'COMPLETED';
  changedAt: Date;
}

export class JourneyStatusChangedEvent implements DomainEvent<JourneyStatusChangedPayload> {
  readonly eventName = JOURNEY_STATUS_CHANGED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: JourneyStatusChangedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}
