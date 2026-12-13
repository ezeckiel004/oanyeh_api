import {
  SendJourneyTurnRemindersUseCase,
  TIER_REMINDER_COOLDOWN_SECONDS,
  USER_REMINDER_COOLDOWN_SECONDS,
} from '../../src/modules/notifications/application/use-cases/send-journey-turn-reminders.use-case';
import { IDevicePushTokenRepository } from '../../src/modules/notifications/domain/ports/device-push-token.repository.port';
import {
  IJourneyTurnReminderReader,
  PendingJourneyTurnCandidate,
} from '../../src/modules/notifications/domain/ports/journey-turn-reminder-reader.port';
import { IPushSenderPort } from '../../src/modules/notifications/domain/ports/push-sender.port';
import { RedisReminderCooldownStoreAdapter } from '../../src/modules/notifications/infrastructure/adapters/redis-reminder-cooldown-store.adapter';
import { IClock } from '../../src/shared/domain/ports/clock.port';

describe('SendJourneyTurnRemindersUseCase (unit)', () => {
  const ALICE = '11111111-1111-4111-8111-111111111111';
  const BOB = '22222222-2222-4222-8222-222222222222';
  const CLAIRE = '33333333-3333-4333-8333-333333333333';
  const JOURNEY_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const JOURNEY_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const TIER_1_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const TIER_2_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const TOKEN_ALICE = 'fcm-alice-valid-token-123456';
  const TOKEN_ALICE_STALE = 'fcm-alice-stale-token-999999';

  function makeClock(isoUtc: string): IClock {
    const fixed = new Date(isoUtc);
    return {
      now: () => new Date(fixed.getTime()),
      todayUtcDateString: () => isoUtc.slice(0, 10),
    };
  }

  function makeCandidate(
    overrides: Partial<PendingJourneyTurnCandidate> = {},
  ): PendingJourneyTurnCandidate {
    const unlockedAt = new Date('2026-12-13T06:00:00.000Z');
    return {
      journeyId: JOURNEY_1,
      tierProgressId: TIER_1_ID,
      tierNumber: 1,
      questionsCount: 5,
      unlockedAt,
      waitingUserId: ALICE,
      waitingUserAnsweredCount: 0,
      partnerUserId: BOB,
      partnerDisplayName: 'Bob',
      partnerAnsweredCount: 5,
      partnerCompletedTier: true,
      partnerLastAnsweredAt: new Date('2026-12-13T11:00:00.000Z'),
      completedTiersTodayUtc: 0,
      ...overrides,
    };
  }

  function makeMocks(candidates: PendingJourneyTurnCandidate[], nowIso = '2026-12-13T14:00:00.000Z') {
    const reminderReader: jest.Mocked<IJourneyTurnReminderReader> = {
      findPendingTurnCandidates: jest.fn().mockResolvedValue(candidates),
    };
    const tokenRepo: jest.Mocked<IDevicePushTokenRepository> = {
      upsertToken: jest.fn(),
      deleteTokenForUser: jest.fn(),
      deleteAllForUser: jest.fn(),
      deleteTokens: jest.fn().mockResolvedValue(undefined),
      findTokensByUserIds: jest.fn().mockResolvedValue(
        new Map<string, string[]>([[ALICE, [TOKEN_ALICE, TOKEN_ALICE_STALE]]]),
      ),
    };
    const cooldownStore = new RedisReminderCooldownStoreAdapter(undefined);
    const pushSender: jest.Mocked<IPushSenderPort> = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendToTokens: jest.fn().mockResolvedValue({
        sentCount: 1,
        invalidTokens: [TOKEN_ALICE_STALE],
      }),
    };

    const useCase = new SendJourneyTurnRemindersUseCase(
      reminderReader,
      tokenRepo,
      cooldownStore,
      pushSender,
      makeClock(nowIso),
    );

    return { useCase, reminderReader, tokenRepo, cooldownStore, pushSender };
  }

  it('dispatches partner-completed priority reminder after >= 2h, includes deep link, and prunes invalid tokens', async () => {
    const candidate = makeCandidate({
      tierNumber: 2,
      waitingUserAnsweredCount: 3,
      questionsCount: 5,
      partnerDisplayName: 'Bob',
      partnerCompletedTier: true,
      partnerLastAnsweredAt: new Date('2026-12-13T11:30:00.000Z'), // 2h30 before 14:00
    });
    const { useCase, pushSender, tokenRepo } = makeMocks([candidate]);

    const summary = await useCase.execute();

    expect(summary).toEqual({
      checkedCandidates: 1,
      eligibleCandidates: 1,
      remindersSent: 1,
      skippedQuietHours: false,
      skippedCooldown: 0,
      invalidTokensRemoved: 1,
    });
    expect(pushSender.sendToTokens).toHaveBeenCalledTimes(1);
    expect(pushSender.sendToTokens).toHaveBeenCalledWith(
      [TOKEN_ALICE, TOKEN_ALICE_STALE],
      expect.objectContaining({
        title: 'Palier 2 · À votre tour',
        body: expect.stringContaining('Plus que 2 questions au palier 2'),
        data: {
          type: 'JOURNEY_TURN_REMINDER',
          route: `/journeys/${JOURNEY_1}/tiers/2`,
          journeyId: JOURNEY_1,
          tierNumber: '2',
        },
      }),
    );
    expect(tokenRepo.deleteTokens).toHaveBeenCalledWith([TOKEN_ALICE_STALE]);
  });

  it('skips when partner finished < 2h ago to avoid duplicating instant push', async () => {
    const recentPartner = makeCandidate({
      partnerCompletedTier: true,
      partnerLastAnsweredAt: new Date('2026-12-13T12:30:00.000Z'), // 1h30 before 14:00
    });
    const { useCase, pushSender } = makeMocks([recentPartner]);

    const summary = await useCase.execute();

    expect(summary.eligibleCandidates).toBe(0);
    expect(summary.remindersSent).toBe(0);
    expect(pushSender.sendToTokens).not.toHaveBeenCalled();
  });

  it('handles both-pending reminders (>= 6h threshold) and ignores < 6h', async () => {
    const tooEarly = makeCandidate({
      partnerCompletedTier: false,
      partnerAnsweredCount: 1,
      partnerLastAnsweredAt: null,
      unlockedAt: new Date('2026-12-13T10:00:00.000Z'), // 4h before 14:00
    });
    const earlyMocks = makeMocks([tooEarly]);
    expect((await earlyMocks.useCase.execute()).remindersSent).toBe(0);

    const ready = makeCandidate({
      partnerCompletedTier: false,
      partnerAnsweredCount: 0,
      partnerLastAnsweredAt: null,
      unlockedAt: new Date('2026-12-13T07:00:00.000Z'), // 7h before 14:00
    });
    const readyMocks = makeMocks([ready]);
    const summary = await readyMocks.useCase.execute();
    expect(summary.remindersSent).toBe(1);
    expect(readyMocks.pushSender.sendToTokens).toHaveBeenCalledWith(
      [TOKEN_ALICE, TOKEN_ALICE_STALE],
      expect.objectContaining({
        title: 'Votre parcours OANYEH vous attend',
        body: expect.stringContaining('palier 1 avec Bob'),
        data: expect.objectContaining({
          type: 'JOURNEY_TURN_REMINDER',
          route: `/journeys/${JOURNEY_1}/tiers/1`,
        }),
      }),
    );
  });

  it('respects daily tier limit (>= 2 completed today) and max inactivity (14 days)', async () => {
    const dailyCapped = makeCandidate({ completedTiersTodayUtc: 2 });
    const dormant = makeCandidate({
      journeyId: JOURNEY_2,
      partnerLastAnsweredAt: new Date('2026-11-25T10:00:00.000Z'), // > 14 days
    });

    const { useCase, pushSender } = makeMocks([dailyCapped, dormant]);
    const summary = await useCase.execute();

    expect(summary.checkedCandidates).toBe(2);
    expect(summary.eligibleCandidates).toBe(0);
    expect(summary.remindersSent).toBe(0);
    expect(pushSender.sendToTokens).not.toHaveBeenCalled();
  });

  it('enforces quiet hours (UTC < 07 or >= 22) unless forceBypassQuietHours is true', async () => {
    const candidate = makeCandidate({
      unlockedAt: new Date('2026-12-12T20:00:00.000Z'),
      partnerLastAnsweredAt: new Date('2026-12-12T22:00:00.000Z'),
    });
    const { useCase, pushSender } = makeMocks([candidate], '2026-12-13T02:00:00.000Z');

    const skippedSummary = await useCase.execute();
    expect(skippedSummary.skippedQuietHours).toBe(true);
    expect(skippedSummary.remindersSent).toBe(0);
    expect(pushSender.sendToTokens).not.toHaveBeenCalled();

    const forcedSummary = await useCase.execute({ forceBypassQuietHours: true });
    expect(forcedSummary.skippedQuietHours).toBe(false);
    expect(forcedSummary.remindersSent).toBe(1);
  });

  it('prioritizes partner-waiting journey for a user and enforces per-user & per-tier cooldowns', async () => {
    const bothPendingOld = makeCandidate({
      journeyId: JOURNEY_2,
      tierProgressId: TIER_2_ID,
      tierNumber: 3,
      partnerUserId: CLAIRE,
      partnerDisplayName: 'Claire',
      partnerCompletedTier: false,
      partnerAnsweredCount: 1,
      partnerLastAnsweredAt: null,
      unlockedAt: new Date('2026-12-13T06:00:00.000Z'),
    });
    const partnerWaiting = makeCandidate({
      journeyId: JOURNEY_1,
      tierProgressId: TIER_1_ID,
      tierNumber: 1,
      partnerUserId: BOB,
      partnerDisplayName: 'Bob',
      partnerCompletedTier: true,
      partnerLastAnsweredAt: new Date('2026-12-13T11:00:00.000Z'),
    });

    const { useCase, pushSender, cooldownStore } = makeMocks([bothPendingOld, partnerWaiting]);

    const firstRun = await useCase.execute();
    expect(firstRun.eligibleCandidates).toBe(2);
    expect(firstRun.remindersSent).toBe(1);
    expect(firstRun.skippedCooldown).toBe(1);
    expect(pushSender.sendToTokens).toHaveBeenCalledWith(
      [TOKEN_ALICE, TOKEN_ALICE_STALE],
      expect.objectContaining({
        title: 'Palier 1 · À votre tour',
      }),
    );

    // Second run shortly after stays blocked by cooldown
    const secondRun = await useCase.execute();
    expect(secondRun.remindersSent).toBe(0);
    expect(secondRun.skippedCooldown).toBe(2);

    // Verify RedisReminderCooldownStoreAdapter in-memory fallback semantics
    const freshKey = 'oanyeh:reminder:test-slot';
    const t0 = new Date('2026-12-13T14:00:00.000Z');
    const tLater = new Date(t0.getTime() + (USER_REMINDER_COOLDOWN_SECONDS + 10) * 1000);
    expect(await cooldownStore.tryAcquireReminderSlot(freshKey, TIER_REMINDER_COOLDOWN_SECONDS, t0)).toBe(true);
    expect(await cooldownStore.tryAcquireReminderSlot(freshKey, TIER_REMINDER_COOLDOWN_SECONDS, t0)).toBe(false);
    expect(await cooldownStore.tryAcquireReminderSlot('oanyeh:reminder:zero', 0, t0)).toBe(true);
    expect(await cooldownStore.tryAcquireReminderSlot('oanyeh:reminder:short', USER_REMINDER_COOLDOWN_SECONDS, t0)).toBe(true);
    expect(await cooldownStore.tryAcquireReminderSlot('oanyeh:reminder:short', USER_REMINDER_COOLDOWN_SECONDS, tLater)).toBe(true);
  });
});
