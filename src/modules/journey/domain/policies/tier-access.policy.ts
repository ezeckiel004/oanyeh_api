import {
  DuoJourneyRecord,
  JourneyTierProgressRecord,
  PublishedQuestionRecord,
  TierStatus,
} from '../entities/journey-types';
import {
  DailyTierLimitReachedError,
  InsufficientPublishedQuestionsError,
  JourneyParticipantForbiddenError,
  TierLockedError,
} from '../errors/journey.errors';
import {
  DEFAULT_QUESTIONS_PER_TIER,
  MAX_TIER_NUMBER,
  MIN_QUESTIONS_PER_TIER,
  MIN_TIER_NUMBER,
  TOTAL_TIERS,
  TierNumber,
  normalizeUuid,
} from '../value-objects/tier-number.vo';

export interface InitialTierSpec {
  tierNumber: number;
  status: TierStatus;
  unlockedAt: Date | null;
}

/**
 * Pure domain policy governing R2 sequential tier access, participant ownership,
 * and 30-tier adaptive progression (tier 1 IN_PROGRESS with 10 initial questions,
 * tiers 2..30 LOCKED and generated adaptively after each previous tier completes).
 */
export class TierAccessPolicy {
  static readonly TOTAL_TIERS = TOTAL_TIERS;
  static readonly MIN_QUESTIONS_PER_TIER = MIN_QUESTIONS_PER_TIER;
  static readonly DEFAULT_QUESTIONS_PER_TIER = DEFAULT_QUESTIONS_PER_TIER;

  static assertValidTierNumber(tierNumber: number): TierNumber {
    return TierNumber.create(tierNumber);
  }

  static assertParticipant(
    journey: Pick<DuoJourneyRecord, 'participantAId' | 'participantBId'>,
    viewerId: string,
  ): void {
    const normalizedViewerId = normalizeUuid(viewerId);
    if (
      normalizedViewerId !== normalizeUuid(journey.participantAId) &&
      normalizedViewerId !== normalizeUuid(journey.participantBId)
    ) {
      throw new JourneyParticipantForbiddenError();
    }
  }

  static assertTierAccessible(
    tier: Pick<JourneyTierProgressRecord, 'tierNumber' | 'status' | 'unlockedAt'>,
    nowUtc: Date = new Date(),
  ): void {
    if (tier.status === 'LOCKED') {
      throw new TierLockedError(tier.tierNumber);
    }
    if (
      tier.status === 'IN_PROGRESS' &&
      tier.unlockedAt &&
      tier.unlockedAt.getTime() > nowUtc.getTime()
    ) {
      throw new DailyTierLimitReachedError(tier.tierNumber, tier.unlockedAt);
    }
  }

  static buildInitialTiersPlan(unlockedAt: Date): InitialTierSpec[] {
    const plan: InitialTierSpec[] = [];
    for (let tierNumber = MIN_TIER_NUMBER; tierNumber <= MAX_TIER_NUMBER; tierNumber += 1) {
      const isFirst = tierNumber === MIN_TIER_NUMBER;
      plan.push({
        tierNumber,
        status: isFirst ? 'IN_PROGRESS' : 'LOCKED',
        unlockedAt: isFirst ? unlockedAt : null,
      });
    }
    return plan;
  }

  static assertSufficientPublishedQuestions(
    questionsByTier: ReadonlyMap<number, readonly PublishedQuestionRecord[]>,
    requiredPerTier = DEFAULT_QUESTIONS_PER_TIER,
    tiersToCheck: readonly number[] = [MIN_TIER_NUMBER],
  ): void {
    for (const tierNumber of tiersToCheck) {
      const tierQuestions = questionsByTier.get(tierNumber) ?? [];
      const validDualVariantQuestions = tierQuestions.filter(
        (q) =>
          q.variants.some((v) => v.faithMode === 'WITH_FAITH') &&
          q.variants.some((v) => v.faithMode === 'WITHOUT_FAITH'),
      );
      if (validDualVariantQuestions.length < requiredPerTier) {
        throw new InsufficientPublishedQuestionsError(
          tierNumber,
          validDualVariantQuestions.length,
          requiredPerTier,
        );
      }
    }
  }
}
