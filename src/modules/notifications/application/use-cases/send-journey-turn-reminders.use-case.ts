import { IClock } from '../../../../shared/domain/ports/clock.port';
import {
  normalizeNotificationUuid,
  PushNotificationPayload,
} from '../../domain/entities/notification-types';
import { IDevicePushTokenRepository } from '../../domain/ports/device-push-token.repository.port';
import {
  IJourneyTurnReminderReader,
  PendingJourneyTurnCandidate,
} from '../../domain/ports/journey-turn-reminder-reader.port';
import { IPushSenderPort } from '../../domain/ports/push-sender.port';
import { IReminderCooldownStore } from '../../domain/ports/reminder-cooldown-store.port';

export const JOURNEY_REMINDER_DAILY_TIER_LIMIT = 2;
export const MIN_PARTNER_WAIT_MS = 2 * 60 * 60 * 1000;
export const MIN_BOTH_PENDING_WAIT_MS = 6 * 60 * 60 * 1000;
export const MAX_REMINDER_INACTIVITY_MS = 14 * 24 * 60 * 60 * 1000;
export const TIER_REMINDER_COOLDOWN_SECONDS = 6 * 60 * 60;
export const USER_REMINDER_COOLDOWN_SECONDS = 3 * 60 * 60;

export interface ExecuteJourneyTurnRemindersOptions {
  forceBypassQuietHours?: boolean;
}

export interface SendJourneyTurnRemindersSummary {
  checkedCandidates: number;
  eligibleCandidates: number;
  remindersSent: number;
  skippedQuietHours: boolean;
  skippedCooldown: number;
  invalidTokensRemoved: number;
}

export class SendJourneyTurnRemindersUseCase {
  constructor(
    private readonly reminderReader: IJourneyTurnReminderReader,
    private readonly tokenRepo: IDevicePushTokenRepository,
    private readonly cooldownStore: IReminderCooldownStore,
    private readonly pushSender: IPushSenderPort,
    private readonly clock: IClock,
  ) {}

  async execute(
    options?: ExecuteJourneyTurnRemindersOptions,
  ): Promise<SendJourneyTurnRemindersSummary> {
    if (!this.pushSender.isConfigured()) {
      return {
        checkedCandidates: 0,
        eligibleCandidates: 0,
        remindersSent: 0,
        skippedQuietHours: false,
        skippedCooldown: 0,
        invalidTokensRemoved: 0,
      };
    }

    const nowUtc = this.clock.now();
    const utcHour = nowUtc.getUTCHours();
    const isWithinActiveHours = utcHour >= 7 && utcHour < 22;
    if (!options?.forceBypassQuietHours && !isWithinActiveHours) {
      return {
        checkedCandidates: 0,
        eligibleCandidates: 0,
        remindersSent: 0,
        skippedQuietHours: true,
        skippedCooldown: 0,
        invalidTokensRemoved: 0,
      };
    }

    const candidates = await this.reminderReader.findPendingTurnCandidates(nowUtc);
    const eligible = candidates
      .filter((candidate) => isEligibleReminderCandidate(candidate, nowUtc))
      .sort((a, b) => {
        if (a.partnerCompletedTier !== b.partnerCompletedTier) {
          return a.partnerCompletedTier ? -1 : 1;
        }
        return getWaitingSince(a).getTime() - getWaitingSince(b).getTime();
      });

    if (eligible.length === 0) {
      return {
        checkedCandidates: candidates.length,
        eligibleCandidates: 0,
        remindersSent: 0,
        skippedQuietHours: false,
        skippedCooldown: 0,
        invalidTokensRemoved: 0,
      };
    }

    const waitingUserIds = Array.from(
      new Set(eligible.map((item) => normalizeNotificationUuid(item.waitingUserId))),
    );
    const tokensByUser = await this.tokenRepo.findTokensByUserIds(waitingUserIds);

    let remindersSent = 0;
    let skippedCooldown = 0;
    const remindedUsersInRun = new Set<string>();
    const invalidTokens = new Set<string>();

    for (const candidate of eligible) {
      const waitingUserId = normalizeNotificationUuid(candidate.waitingUserId);
      const userTokens = Array.from(new Set(tokensByUser.get(waitingUserId) ?? []));
      if (userTokens.length === 0) {
        continue;
      }

      if (remindedUsersInRun.has(waitingUserId)) {
        skippedCooldown += 1;
        continue;
      }

      const journeyId = normalizeNotificationUuid(candidate.journeyId);
      const turnCooldownKey = `oanyeh:reminder:turn:${journeyId}:${candidate.tierNumber}:${waitingUserId}`;
      const turnSlotAcquired = await this.cooldownStore.tryAcquireReminderSlot(
        turnCooldownKey,
        TIER_REMINDER_COOLDOWN_SECONDS,
        nowUtc,
      );
      if (!turnSlotAcquired) {
        skippedCooldown += 1;
        continue;
      }

      const userCooldownKey = `oanyeh:reminder:user:${waitingUserId}`;
      const userSlotAcquired = await this.cooldownStore.tryAcquireReminderSlot(
        userCooldownKey,
        USER_REMINDER_COOLDOWN_SECONDS,
        nowUtc,
      );
      if (!userSlotAcquired) {
        skippedCooldown += 1;
        continue;
      }

      const payload = buildReminderPushPayload(candidate);
      const dispatchResult = await this.pushSender.sendToTokens(userTokens, payload);
      for (const badToken of dispatchResult.invalidTokens) {
        invalidTokens.add(badToken);
      }

      if (dispatchResult.sentCount > 0) {
        remindersSent += 1;
        remindedUsersInRun.add(waitingUserId);
      }
    }

    const invalidTokenList = Array.from(invalidTokens);
    if (invalidTokenList.length > 0) {
      await this.tokenRepo.deleteTokens(invalidTokenList);
    }

    return {
      checkedCandidates: candidates.length,
      eligibleCandidates: eligible.length,
      remindersSent,
      skippedQuietHours: false,
      skippedCooldown,
      invalidTokensRemoved: invalidTokenList.length,
    };
  }
}

function getWaitingSince(candidate: PendingJourneyTurnCandidate): Date {
  if (candidate.partnerCompletedTier && candidate.partnerLastAnsweredAt) {
    return candidate.partnerLastAnsweredAt;
  }
  return candidate.unlockedAt;
}

function isEligibleReminderCandidate(
  candidate: PendingJourneyTurnCandidate,
  nowUtc: Date,
): boolean {
  if (candidate.waitingUserAnsweredCount >= candidate.questionsCount) {
    return false;
  }
  if (candidate.completedTiersTodayUtc >= JOURNEY_REMINDER_DAILY_TIER_LIMIT) {
    return false;
  }

  const waitingSinceMs = getWaitingSince(candidate).getTime();
  const elapsedMs = nowUtc.getTime() - waitingSinceMs;
  if (elapsedMs > MAX_REMINDER_INACTIVITY_MS) {
    return false;
  }

  if (candidate.partnerCompletedTier) {
    return elapsedMs >= MIN_PARTNER_WAIT_MS;
  }
  return elapsedMs >= MIN_BOTH_PENDING_WAIT_MS;
}

function buildReminderPushPayload(candidate: PendingJourneyTurnCandidate): PushNotificationPayload {
  const journeyId = normalizeNotificationUuid(candidate.journeyId);
  const tierNumber = candidate.tierNumber;
  const trimmedPartnerName = candidate.partnerDisplayName?.trim() ?? '';
  const partnerLabel = trimmedPartnerName.length > 0 ? trimmedPartnerName : 'Votre partenaire';
  const remaining = Math.max(1, candidate.questionsCount - candidate.waitingUserAnsweredCount);

  if (candidate.partnerCompletedTier) {
    const body =
      candidate.waitingUserAnsweredCount === 0
        ? `${partnerLabel} a terminé le palier ${tierNumber} et vous attend pour révéler vos réponses.`
        : `Plus que ${remaining} question${remaining > 1 ? 's' : ''} au palier ${tierNumber} ! ${partnerLabel} attend votre tour pour la révélation.`;

    return {
      title: `Palier ${tierNumber} · À votre tour`,
      body,
      data: {
        type: 'JOURNEY_TURN_REMINDER',
        route: `/journeys/${journeyId}/tiers/${tierNumber}`,
        journeyId,
        tierNumber: String(tierNumber),
      },
    };
  }

  return {
    title: 'Votre parcours OANYEH vous attend',
    body: `Prenez 2 minutes pour avancer au palier ${tierNumber} avec ${partnerLabel}.`,
    data: {
      type: 'JOURNEY_TURN_REMINDER',
      route: `/journeys/${journeyId}/tiers/${tierNumber}`,
      journeyId,
      tierNumber: String(tierNumber),
    },
  };
}
