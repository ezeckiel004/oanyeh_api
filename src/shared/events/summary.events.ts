import { DomainEvent } from '../domain/domain-event';

export const SUMMARY_READY_EVENT = 'summary.ready';

export interface SummaryReadyPayload {
  journeyId: string;
  tierNumber: number;
  participantAId: string;
  participantBId: string;
  summaryStatus: 'READY' | 'FAILED';
  readyAt: Date;
}

export class SummaryReadyEvent implements DomainEvent<SummaryReadyPayload> {
  readonly eventName = SUMMARY_READY_EVENT;
  readonly occurredAt: Date;

  constructor(
    public readonly payload: SummaryReadyPayload,
    public readonly correlationId?: string,
    occurredAt?: Date,
  ) {
    this.occurredAt = occurredAt ?? new Date();
  }
}
