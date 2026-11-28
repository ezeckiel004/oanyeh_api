import { DomainEvent } from '../domain-event';

export const DOMAIN_EVENT_BUS = Symbol('DOMAIN_EVENT_BUS');

export interface IDomainEventBus {
  publish<TPayload>(event: DomainEvent<TPayload>): Promise<void>;
  publishAll(events: readonly DomainEvent[]): Promise<void>;
}
