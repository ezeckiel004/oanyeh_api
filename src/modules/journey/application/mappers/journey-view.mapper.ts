import {
  DuoJourneyRecord,
  FaithPreference,
  JourneyTierProgressRecord,
  ParticipantProfileRecord,
  TierDetailPersistenceData,
  TierProgressCountsRecord,
} from '../../domain/entities/journey-types';
import { JourneyFaithModePolicy } from '../../domain/policies/journey-faith-mode.policy';
import {
  DailyTierLimitPolicy,
  JourneyChapterPolicy,
} from '../../domain/policies/journey-chapter.policy';
import {
  AnswerPublicOutput,
  JourneyDetailOutput,
  JourneyListItemOutput,
  JourneyTierSummaryBadgeOutput,
  PublicPartnerProfileSummaryOutput,
  TierDetailOutput,
  TierQuestionOutput,
} from '../dtos/journey.dtos';

const EARTH_RADIUS_KM = 6371;

export class JourneyViewMapper {
  static resolvePartnerId(journey: DuoJourneyRecord, viewerId: string): string {
    return journey.participantAId === viewerId ? journey.participantBId : journey.participantAId;
  }

  static toPartnerSummary(
    caller: ParticipantProfileRecord | null,
    partner: ParticipantProfileRecord | null,
    partnerId: string,
    nowUtc: Date,
  ): PublicPartnerProfileSummaryOutput {
    if (!partner) {
      return {
        userId: partnerId,
        displayName: 'Utilisateur',
        age: 18,
        city: null,
        countryCode: 'FR',
        distanceKm: null,
        bio: null,
        avatarUrl: null,
        relationshipMode: 'DATING',
        faithPreference: 'WITHOUT_FAITH',
        intentions: [],
        values: [],
      };
    }

    return {
      userId: partner.userId,
      displayName: partner.displayName,
      age: JourneyViewMapper.calculateAgeInYearsUtc(partner.birthDate, nowUtc),
      city: partner.city,
      countryCode: partner.countryCode,
      distanceKm: caller ? JourneyViewMapper.computeRoundedDistanceKm(caller, partner) : null,
      bio: partner.bio,
      avatarUrl: partner.avatarUrl,
      relationshipMode: partner.relationshipMode,
      faithPreference: partner.faithPreference,
      intentions: [...partner.intentions],
      values: [...partner.values],
    };
  }

  static toListItem(
    journey: DuoJourneyRecord,
    caller: ParticipantProfileRecord | null,
    partner: ParticipantProfileRecord | null,
    partnerId: string,
    nowUtc: Date,
  ): JourneyListItemOutput {
    return {
      journeyId: journey.id,
      matchId: journey.matchId,
      mode: journey.mode,
      faithMode: journey.faithMode,
      status: journey.status,
      currentTierNumber: journey.currentTierNumber,
      totalTiers: journey.totalTiers,
      partner: JourneyViewMapper.toPartnerSummary(caller, partner, partnerId, nowUtc),
      startedAt: journey.startedAt.toISOString(),
      completedAt: journey.completedAt ? journey.completedAt.toISOString() : null,
    };
  }

  static toJourneyDetail(
    journey: DuoJourneyRecord,
    tiers: readonly JourneyTierProgressRecord[],
    counts: readonly TierProgressCountsRecord[],
    caller: ParticipantProfileRecord | null,
    partner: ParticipantProfileRecord | null,
    partnerId: string,
    nowUtc: Date,
  ): JourneyDetailOutput {
    const countsByTier = new Map<number, TierProgressCountsRecord>(
      counts.map((c) => [c.tierNumber, c]),
    );

    const dailyStatus = DailyTierLimitPolicy.computeDailyStatus(tiers, nowUtc);
    const tierBadges: JourneyTierSummaryBadgeOutput[] = [...tiers]
      .sort((a, b) => a.tierNumber - b.tierNumber)
      .map((tier) => {
        const tierCounts = countsByTier.get(tier.tierNumber);
        const chapter = JourneyChapterPolicy.getChapterForTier(tier.tierNumber);
        return {
          tierNumber: tier.tierNumber,
          chapterNumber: chapter.chapterNumber,
          chapterTitle: chapter.chapterTitle,
          isAiGenerated: tier.isAiGenerated ?? false,
          status: tier.status,
          questionsCount: tier.questionsCount,
          myAnsweredCount: tierCounts?.myAnsweredCount ?? 0,
          partnerAnsweredCount: tierCounts?.partnerAnsweredCount ?? 0,
          isRevealed: tier.status === 'COMPLETED',
          unlockedAt: tier.unlockedAt ? tier.unlockedAt.toISOString() : null,
          completedAt: tier.completedAt ? tier.completedAt.toISOString() : null,
        };
      });

    return {
      journeyId: journey.id,
      matchId: journey.matchId,
      mode: journey.mode,
      faithMode: journey.faithMode,
      status: journey.status,
      currentTierNumber: journey.currentTierNumber,
      totalTiers: journey.totalTiers,
      dailyTiersCompletedCount: dailyStatus.dailyTiersCompletedCount,
      dailyTierLimit: dailyStatus.dailyTierLimit,
      dailyLimitReached: dailyStatus.dailyLimitReached,
      nextTierAvailableAt: dailyStatus.nextTierAvailableAt
        ? dailyStatus.nextTierAvailableAt.toISOString()
        : null,
      partner: JourneyViewMapper.toPartnerSummary(caller, partner, partnerId, nowUtc),
      tiers: tierBadges,
      startedAt: journey.startedAt.toISOString(),
      completedAt: journey.completedAt ? journey.completedAt.toISOString() : null,
    };
  }

  /**
   * R1 invariant: maps ONLY viewer's own answer + partnerHasAnswered boolean.
   * partnerAnswer is NEVER included even when tier.status === 'COMPLETED'.
   */
  static toTierDetail(
    data: TierDetailPersistenceData,
    effectiveFaithMode: FaithPreference,
  ): TierDetailOutput {
    const tier = data.tier;
    if (!tier) {
      throw new Error('Tier progress is required to build TierDetailOutput.');
    }

    const viewerAnswerByQuestionId = new Map(
      data.viewerAnswers.map((answer) => [answer.journeyQuestionId, answer]),
    );

    const questions: TierQuestionOutput[] = [...data.questions]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((q) => {
        const variant = JourneyFaithModePolicy.selectVariant(q.variants, effectiveFaithMode);
        const sortedOptions = [...variant.options].sort((a, b) => a.orderIndex - b.orderIndex);
        const rawAnswer = viewerAnswerByQuestionId.get(q.id);

        let myAnswer: AnswerPublicOutput | null = null;
        if (rawAnswer) {
          const matchedOption = rawAnswer.selectedOptionKey
            ? sortedOptions.find((opt) => opt.optionKey === rawAnswer.selectedOptionKey)
            : undefined;
          myAnswer = {
            answerId: rawAnswer.id,
            selectedOptionKey: rawAnswer.selectedOptionKey,
            selectedOptionLabel: matchedOption ? matchedOption.label : null,
            textResponse: rawAnswer.textResponse,
            submittedAt: rawAnswer.submittedAt.toISOString(),
          };
        }

        return {
          journeyQuestionId: q.id,
          orderIndex: q.orderIndex,
          category: q.category,
          questionType: q.questionType,
          promptText: variant.promptText,
          helperText: variant.helperText,
          options: sortedOptions.map((opt) => ({
            optionKey: opt.optionKey,
            label: opt.label,
            orderIndex: opt.orderIndex,
          })),
          myAnswer,
          partnerHasAnswered: data.partnerAnsweredQuestionIds.has(q.id),
        };
      });

    const chapter = JourneyChapterPolicy.getChapterForTier(tier.tierNumber);
    return {
      journeyId: data.journey.id,
      tierNumber: tier.tierNumber,
      totalTiers: data.journey.totalTiers,
      chapterNumber: chapter.chapterNumber,
      chapterTitle: chapter.chapterTitle,
      isAiGenerated: tier.isAiGenerated ?? false,
      status: tier.status,
      isRevealed: tier.status === 'COMPLETED',
      myAnsweredCount: data.viewerAnswers.length,
      partnerAnsweredCount: data.partnerAnsweredQuestionIds.size,
      totalQuestions: questions.length,
      summaryAvailable: tier.status === 'COMPLETED' && data.summaryStatus === 'READY',
      questions,
    };
  }

  private static calculateAgeInYearsUtc(birthDate: Date, nowUtc: Date): number {
    let age = nowUtc.getUTCFullYear() - birthDate.getUTCFullYear();
    const currentMonth = nowUtc.getUTCMonth();
    const currentDay = nowUtc.getUTCDate();

    if (
      currentMonth < birthDate.getUTCMonth() ||
      (currentMonth === birthDate.getUTCMonth() && currentDay < birthDate.getUTCDate())
    ) {
      age -= 1;
    }

    return Math.max(18, age);
  }

  private static computeRoundedDistanceKm(
    caller: Pick<ParticipantProfileRecord, 'latitude' | 'longitude'>,
    partner: Pick<ParticipantProfileRecord, 'latitude' | 'longitude'>,
  ): number | null {
    if (
      caller.latitude === null ||
      caller.longitude === null ||
      partner.latitude === null ||
      partner.longitude === null
    ) {
      return null;
    }

    const toRad = (deg: number): number => (deg * Math.PI) / 180;
    const dLat = toRad(partner.latitude - caller.latitude);
    const dLng = toRad(partner.longitude - caller.longitude);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(caller.latitude)) *
        Math.cos(toRad(partner.latitude)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(EARTH_RADIUS_KM * c);
  }
}
