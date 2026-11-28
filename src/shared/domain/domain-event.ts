export interface DomainEvent<TPayload = unknown> {
  readonly eventName: string;
  readonly occurredAt: Date;
  readonly correlationId?: string;
  readonly payload: TPayload;
}
