import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DomainEvent } from '../../domain/domain-event';
import { IDomainEventBus } from '../../domain/ports/domain-event-bus.port';

@Injectable()
export class EventEmitterDomainEventBus implements IDomainEventBus {
  constructor(private readonly eventEmitter: EventEmitter2) {}

  async publish<TPayload>(event: DomainEvent<TPayload>): Promise<void> {
    await this.eventEmitter.emitAsync(event.eventName, event);
  }

  async publishAll(events: readonly DomainEvent[]): Promise<void> {
    for (const event of events) {
      await this.publish(event);
    }
  }
}
