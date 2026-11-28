import { DomainEvent } from '../domain/domain-event';

export const ACCOUNT_BLOCKED_EVENT = 'account.blocked';
export const ACCOUNT_DELETED_EVENT = 'account.deleted';
export const ACCOUNT_STATUS_CHANGED_EVENT = 'account.status_changed';

export interface AccountBlockedPayload {
  blockerUserId: string;
  blockedUserId: string;
  affectedMatchIds: string[];
  affectedJourneyIds: string[];
  affectedConversationIds: string[];
}

export class AccountBlockedEvent implements DomainEvent<AccountBlockedPayload> {
  readonly eventName = ACCOUNT_BLOCKED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: AccountBlockedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}

export interface AccountDeletedPayload {
  userId: string;
  affectedMatchIds: string[];
  affectedJourneyIds: string[];
  affectedConversationIds: string[];
}

export class AccountDeletedEvent implements DomainEvent<AccountDeletedPayload> {
  readonly eventName = ACCOUNT_DELETED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: AccountDeletedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}

export interface AccountStatusChangedPayload {
  userId: string;
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';
}

export class AccountStatusChangedEvent implements DomainEvent<AccountStatusChangedPayload> {
  readonly eventName = ACCOUNT_STATUS_CHANGED_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: AccountStatusChangedPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}
