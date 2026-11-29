import {
  FaithPreference,
  ParticipantProfileRecord,
  QuestionVariantRecord,
  TierStatus,
} from '../entities/journey-types';

export type FaithParticipantState = Pick<
  ParticipantProfileRecord,
  'faithPreference' | 'hasActiveFaithConsent'
>;

/**
 * R3 policy:
 * - A DuoJourney uses WITH_FAITH if and only if BOTH participants selected WITH_FAITH
 *   AND hold an active SENSITIVE_DATA_FAITH_AND_VALUES consent.
 * - Otherwise it falls back cleanly to WITHOUT_FAITH without blocking access.
 * - If a participant revokes faith consent mid-journey, non-completed tiers automatically
 *   fall back to WITHOUT_FAITH (INV-R3-03).
 */
export class JourneyFaithModePolicy {
  static canUseFaith(participant: FaithParticipantState | null | undefined): boolean {
    return Boolean(
      participant &&
      participant.faithPreference === 'WITH_FAITH' &&
      participant.hasActiveFaithConsent,
    );
  }

  static resolveFaithMode(
    participantA: FaithParticipantState | null | undefined,
    participantB: FaithParticipantState | null | undefined,
  ): FaithPreference {
    if (
      JourneyFaithModePolicy.canUseFaith(participantA) &&
      JourneyFaithModePolicy.canUseFaith(participantB)
    ) {
      return 'WITH_FAITH';
    }
    return 'WITHOUT_FAITH';
  }

  static resolveEffectiveTierFaithMode(
    journeyFaithMode: FaithPreference,
    tierStatus: TierStatus,
    participantA: FaithParticipantState | null | undefined,
    participantB: FaithParticipantState | null | undefined,
  ): FaithPreference {
    if (journeyFaithMode === 'WITHOUT_FAITH') {
      return 'WITHOUT_FAITH';
    }
    if (tierStatus === 'COMPLETED') {
      return journeyFaithMode;
    }
    return JourneyFaithModePolicy.resolveFaithMode(participantA, participantB);
  }

  static selectVariant(
    variants: readonly QuestionVariantRecord[],
    targetFaithMode: FaithPreference,
  ): QuestionVariantRecord {
    const preferred = variants.find((v) => v.faithMode === targetFaithMode);
    if (preferred) {
      return preferred;
    }

    const fallback = variants.find((v) => v.faithMode === 'WITHOUT_FAITH');
    if (fallback) {
      return fallback;
    }

    if (variants.length > 0) {
      return variants[0];
    }

    throw new Error('Question has no variants available.');
  }
}
