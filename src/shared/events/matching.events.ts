import { DomainEvent } from '../domain/domain-event';

export const MATCH_CREATED_EVENT = 'matching.match_created';
export const MATCH_UNMATCHED_EVENT = 'matching.match_unmatched';
export const INTEREST_RECEIVED_EVENT = 'matching.interest_received';

export interface InterestReceivedPayload {
  fromUserId: string;
  toUserId: string;
  mode: 'DATING' | 'FRIENDSHIP';
  decidedAt: Date;
}

export class InterestReceivedEvent implements DomainEvent<InterestReceivedPayload> {
  readonly eventName = INTEREST_RECEIVED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: InterestReceivedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}

export interface MatchCreatedPayload {
  matchId: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: 'DATING' | 'FRIENDSHIP';
  matchedAt: Date;
}

export class MatchCreatedEvent implements DomainEvent<MatchCreatedPayload> {
  readonly eventName = MATCH_CREATED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: MatchCreatedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}

export interface MatchUnmatchedPayload {
  matchId: string;
  userLowId: string;
  userHighId: string;
  closedById: string;
  closedAt: Date;
}

export class MatchUnmatchedEvent implements DomainEvent<MatchUnmatchedPayload> {
  readonly eventName = MATCH_UNMATCHED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: MatchUnmatchedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}
