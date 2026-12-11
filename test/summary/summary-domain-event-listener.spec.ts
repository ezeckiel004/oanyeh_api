import { JourneyTierRevealedEvent } from '../../src/shared/events/journey.events';
import { SummaryDomainEventListener } from '../../src/modules/summary/infrastructure/processors/summary-domain-event.listener';
import { SummaryGenerationProcessor } from '../../src/modules/summary/infrastructure/processors/summary-generation.processor';

describe('SummaryDomainEventListener', () => {
  const sampleEvent = new JourneyTierRevealedEvent(
    {
      journeyId: '11111111-1111-4111-8111-111111111111',
      tierNumber: 1,
      participantAId: '33333333-3333-4333-8333-333333333333',
      participantBId: '44444444-4444-4444-8444-444444444444',
      unlockedTierNumber: 2,
      journeyCompleted: false,
      revealedAt: new Date('2026-12-11T08:00:00.000Z'),
    },
    'corr-1',
    new Date('2026-12-11T08:00:00.000Z'),
  );

  function flushImmediate(): Promise<void> {
    return new Promise((resolve) => setImmediate(resolve));
  }

  it('runs inline when SummaryGenerationProcessor is null even if redis client is null or ready', async () => {
    const execute = jest.fn().mockResolvedValue({
      summary: { id: 'sum-1', status: 'READY', source: 'AI_EXTERNAL' },
      usedFallback: false,
      alreadyReady: false,
    });

    const listenerWithNullRedis = new SummaryDomainEventListener(
      { execute } as never,
      { getClient: () => null } as never,
      { error: jest.fn() } as never,
      null,
    );
    listenerWithNullRedis.handleTierRevealed(sampleEvent);
    await flushImmediate();
    expect(execute).toHaveBeenCalledTimes(1);

    const listenerWithReadyRedis = new SummaryDomainEventListener(
      { execute } as never,
      { getClient: () => ({ status: 'ready' }) } as never,
      { error: jest.fn() } as never,
      null,
    );
    listenerWithReadyRedis.handleTierRevealed(sampleEvent);
    await flushImmediate();
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('skips inline fallback when SummaryGenerationProcessor is active and Redis is ready', async () => {
    const execute = jest.fn();
    const fakeProcessor = Object.create(
      SummaryGenerationProcessor.prototype,
    ) as SummaryGenerationProcessor;

    const listener = new SummaryDomainEventListener(
      { execute } as never,
      { getClient: () => ({ status: 'ready' }) } as never,
      { error: jest.fn() } as never,
      fakeProcessor,
    );

    listener.handleTierRevealed(sampleEvent);
    await flushImmediate();
    expect(execute).not.toHaveBeenCalled();
  });
});
