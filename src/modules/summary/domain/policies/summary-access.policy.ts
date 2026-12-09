import { SummaryJourneyRecord, SummaryTierProgressRecord } from '../entities/summary-types';
import {
  SummaryParticipantForbiddenError,
  SummaryTierNotRevealedError,
} from '../errors/summary.errors';
import { normalizeUuid, SummaryTierNumber } from '../value-objects/summary-values.vo';

/**
 * Pure domain policy enforcing R1 (summary inaccessible before tier completion)
 * and strict duo participant authorization.
 */
export class SummaryAccessPolicy {
  static assertValidTierNumber(tierNumber: number): SummaryTierNumber {
    return SummaryTierNumber.create(tierNumber);
  }

  static assertParticipant(
    journey: Pick<SummaryJourneyRecord, 'participantAId' | 'participantBId'>,
    viewerId: string,
  ): void {
    const normalizedViewerId = normalizeUuid(viewerId);
    const participantAId = normalizeUuid(journey.participantAId);
    const participantBId = normalizeUuid(journey.participantBId);

    if (normalizedViewerId !== participantAId && normalizedViewerId !== participantBId) {
      throw new SummaryParticipantForbiddenError();
    }
  }

  static assertTierRevealed(tier: Pick<SummaryTierProgressRecord, 'tierNumber' | 'status'>): void {
    if (tier.status !== 'COMPLETED') {
      throw new SummaryTierNotRevealedError(tier.tierNumber);
    }
  }
}
