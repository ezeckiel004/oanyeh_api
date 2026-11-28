import { CandidateProfile } from '../../domain/entities/matching-types';
import { MatchCompatibilityPolicy } from '../../domain/policies/match-compatibility.policy';
import { PublicPartnerProfileSummaryOutput } from '../dtos/matching.dtos';

export class PublicPartnerProfileMapper {
  static toSummary(
    caller: Pick<CandidateProfile, 'latitude' | 'longitude'> | null,
    partner: CandidateProfile,
    nowUtc: Date,
  ): PublicPartnerProfileSummaryOutput {
    const distanceKm = caller
      ? MatchCompatibilityPolicy.computeRoundedDistanceKm(caller, partner)
      : null;

    return {
      userId: partner.userId,
      displayName: partner.displayName,
      age: MatchCompatibilityPolicy.calculateAgeInYearsUtc(partner.birthDate, nowUtc),
      city: partner.city,
      countryCode: partner.countryCode,
      distanceKm,
      bio: partner.bio,
      avatarUrl: partner.avatarUrl,
      relationshipMode: partner.relationshipMode,
      faithPreference: partner.faithPreference,
      intentions: [...partner.intentions],
      values: [...partner.values],
    };
  }
}
