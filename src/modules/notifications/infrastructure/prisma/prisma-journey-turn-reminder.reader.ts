import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { normalizeNotificationUuid } from '../../domain/entities/notification-types';
import {
  IJourneyTurnReminderReader,
  PendingJourneyTurnCandidate,
} from '../../domain/ports/journey-turn-reminder-reader.port';

export class PrismaJourneyTurnReminderReader implements IJourneyTurnReminderReader {
  constructor(private readonly prisma: PrismaService) {}

  async findPendingTurnCandidates(nowUtc: Date): Promise<PendingJourneyTurnCandidate[]> {
    const utcDayStart = new Date(
      Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate(), 0, 0, 0, 0),
    );

    const journeys = await this.prisma.duoJourney.findMany({
      where: {
        status: 'ACTIVE',
        match: {
          status: 'ACTIVE',
        },
        participantA: {
          status: 'ACTIVE',
          deletedAt: null,
        },
        participantB: {
          status: 'ACTIVE',
          deletedAt: null,
        },
      },
      select: {
        id: true,
        participantAId: true,
        participantBId: true,
        currentTierNumber: true,
        startedAt: true,
        participantA: {
          select: {
            id: true,
            profile: {
              select: { displayName: true },
            },
            devicePushTokens: {
              take: 1,
              select: { id: true },
            },
          },
        },
        participantB: {
          select: {
            id: true,
            profile: {
              select: { displayName: true },
            },
            devicePushTokens: {
              take: 1,
              select: { id: true },
            },
          },
        },
        tiers: {
          where: {
            status: { in: ['IN_PROGRESS', 'COMPLETED'] },
          },
          select: {
            id: true,
            tierNumber: true,
            status: true,
            questionsCount: true,
            unlockedAt: true,
            completedAt: true,
            answers: {
              select: {
                authorUserId: true,
                submittedAt: true,
              },
            },
          },
        },
      },
    });

    if (journeys.length === 0) {
      return [];
    }

    const involvedUserIds = Array.from(
      new Set(
        journeys.flatMap((j) => [
          normalizeNotificationUuid(j.participantAId),
          normalizeNotificationUuid(j.participantBId),
        ]),
      ),
    );

    const blocks = await this.prisma.userBlock.findMany({
      where: {
        OR: [
          { blockerUserId: { in: involvedUserIds } },
          { blockedUserId: { in: involvedUserIds } },
        ],
      },
      select: {
        blockerUserId: true,
        blockedUserId: true,
      },
    });

    const blockedPairs = new Set(
      blocks.map((b) => toCanonicalPairKey(b.blockerUserId, b.blockedUserId)),
    );

    const candidates: PendingJourneyTurnCandidate[] = [];

    for (const journey of journeys) {
      const participantAId = normalizeNotificationUuid(journey.participantAId);
      const participantBId = normalizeNotificationUuid(journey.participantBId);
      if (blockedPairs.has(toCanonicalPairKey(participantAId, participantBId))) {
        continue;
      }

      const currentTier = journey.tiers.find(
        (t) => t.tierNumber === journey.currentTierNumber && t.status === 'IN_PROGRESS',
      );
      if (!currentTier) {
        continue;
      }

      const completedTiersTodayUtc = journey.tiers.filter(
        (t) => t.status === 'COMPLETED' && t.completedAt && t.completedAt >= utcDayStart,
      ).length;

      let countA = 0;
      let countB = 0;
      let lastAnsweredA: Date | null = null;
      let lastAnsweredB: Date | null = null;

      for (const answer of currentTier.answers) {
        const authorId = normalizeNotificationUuid(answer.authorUserId);
        if (authorId === participantAId) {
          countA += 1;
          if (!lastAnsweredA || answer.submittedAt > lastAnsweredA) {
            lastAnsweredA = answer.submittedAt;
          }
        } else if (authorId === participantBId) {
          countB += 1;
          if (!lastAnsweredB || answer.submittedAt > lastAnsweredB) {
            lastAnsweredB = answer.submittedAt;
          }
        }
      }

      const unlockedAt = currentTier.unlockedAt ?? journey.startedAt;
      const aHasTokens = journey.participantA.devicePushTokens.length > 0;
      const bHasTokens = journey.participantB.devicePushTokens.length > 0;
      const aName = journey.participantA.profile?.displayName ?? null;
      const bName = journey.participantB.profile?.displayName ?? null;

      if (countA < currentTier.questionsCount && aHasTokens) {
        candidates.push({
          journeyId: journey.id,
          tierProgressId: currentTier.id,
          tierNumber: currentTier.tierNumber,
          questionsCount: currentTier.questionsCount,
          unlockedAt,
          waitingUserId: participantAId,
          waitingUserAnsweredCount: countA,
          partnerUserId: participantBId,
          partnerDisplayName: bName,
          partnerAnsweredCount: countB,
          partnerCompletedTier: countB >= currentTier.questionsCount,
          partnerLastAnsweredAt: lastAnsweredB,
          completedTiersTodayUtc,
        });
      }

      if (countB < currentTier.questionsCount && bHasTokens) {
        candidates.push({
          journeyId: journey.id,
          tierProgressId: currentTier.id,
          tierNumber: currentTier.tierNumber,
          questionsCount: currentTier.questionsCount,
          unlockedAt,
          waitingUserId: participantBId,
          waitingUserAnsweredCount: countB,
          partnerUserId: participantAId,
          partnerDisplayName: aName,
          partnerAnsweredCount: countA,
          partnerCompletedTier: countA >= currentTier.questionsCount,
          partnerLastAnsweredAt: lastAnsweredA,
          completedTiersTodayUtc,
        });
      }
    }

    return candidates;
  }
}

function toCanonicalPairKey(rawA: string, rawB: string): string {
  const a = normalizeNotificationUuid(rawA);
  const b = normalizeNotificationUuid(rawB);
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}
