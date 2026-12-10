import { JourneyTierProgressRecord } from '../entities/journey-types';
import { DAILY_TIER_LIMIT } from '../value-objects/tier-number.vo';

export interface JourneyChapterMeta {
  chapterNumber: number;
  chapterTitle: string;
  focusDescription: string;
}

const CHAPTERS: readonly JourneyChapterMeta[] = [
  {
    chapterNumber: 1,
    chapterTitle: 'Brise-glace & Humour',
    focusDescription:
      'Questions légères, comiques, anecdotes spontanées et préférences décalées pour rire ensemble.',
  },
  {
    chapterNumber: 2,
    chapterTitle: 'Quotidien & Lifestyle',
    focusDescription:
      'Rythme de vie, habitudes, loisirs, organisation et petites attentions du quotidien.',
  },
  {
    chapterNumber: 3,
    chapterTitle: 'Scénarios & Dilemmes',
    focusDescription:
      'Mises en situation créatives (« Et si… »), choix improbables et réflexes d’équipe.',
  },
  {
    chapterNumber: 4,
    chapterTitle: 'Valeurs & Communication',
    focusDescription:
      'Confiance, gestion des désaccords, écoute, limites personnelles et repères relationnels.',
  },
  {
    chapterNumber: 5,
    chapterTitle: 'Projets & Futur',
    focusDescription:
      'Rêves, voyages, équilibre vie pro/perso, finances simples et projection à 3-5 ans.',
  },
  {
    chapterNumber: 6,
    chapterTitle: 'Complicité & Profondeur',
    focusDescription:
      'Attentes profondes, engagement durable, gratitude, transmission et sens de la vie.',
  },
];

export interface DailyTierLimitStatus {
  dailyTiersCompletedCount: number;
  dailyTierLimit: number;
  dailyLimitReached: boolean;
  nextTierAvailableAt: Date | null;
}

export class JourneyChapterPolicy {
  static getChapterForTier(tierNumber: number): JourneyChapterMeta {
    const safeTier = Math.max(1, Math.min(30, Math.floor(tierNumber)));
    const index = Math.min(CHAPTERS.length - 1, Math.floor((safeTier - 1) / 5));
    return CHAPTERS[index];
  }
}

export class DailyTierLimitPolicy {
  static readonly LIMIT = DAILY_TIER_LIMIT;

  static getUtcDayStart(nowUtc: Date): Date {
    return new Date(
      Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate(), 0, 0, 0, 0),
    );
  }

  static getNextUtcMidnight(nowUtc: Date): Date {
    return new Date(
      Date.UTC(
        nowUtc.getUTCFullYear(),
        nowUtc.getUTCMonth(),
        nowUtc.getUTCDate() + 1,
        0,
        0,
        0,
        0,
      ),
    );
  }

  static computeDailyStatus(
    tiers: readonly Pick<JourneyTierProgressRecord, 'status' | 'unlockedAt' | 'completedAt'>[],
    nowUtc: Date,
  ): DailyTierLimitStatus {
    const dayStartMs = DailyTierLimitPolicy.getUtcDayStart(nowUtc).getTime();
    const nowMs = nowUtc.getTime();

    let completedToday = 0;
    let delayedUnlockAt: Date | null = null;

    for (const tier of tiers) {
      if (
        tier.status === 'COMPLETED' &&
        tier.completedAt &&
        tier.completedAt.getTime() >= dayStartMs
      ) {
        completedToday += 1;
      }
      if (
        tier.status === 'IN_PROGRESS' &&
        tier.unlockedAt &&
        tier.unlockedAt.getTime() > nowMs
      ) {
        if (!delayedUnlockAt || tier.unlockedAt.getTime() < delayedUnlockAt.getTime()) {
          delayedUnlockAt = tier.unlockedAt;
        }
      }
    }

    const dailyLimitReached = delayedUnlockAt !== null;
    return {
      dailyTiersCompletedCount: completedToday,
      dailyTierLimit: DailyTierLimitPolicy.LIMIT,
      dailyLimitReached,
      nextTierAvailableAt: delayedUnlockAt,
    };
  }
}
