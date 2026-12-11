import {
  CandidateProfile,
  Gender,
  LocationFilterMode,
  MatchMode,
  RelationshipMode,
} from '../entities/matching-types';
import {
  IncompatibleMatchModeError,
  InvalidRadiusError,
  RadiusLocationRequiredError,
} from '../errors/matching.errors';

export interface LocationFilterOptions {
  locationMode: LocationFilterMode;
  radiusKm: number | null;
}

export interface RankedCandidate {
  candidate: CandidateProfile;
  score: number;
  reasonTags: string[];
  distanceKm: number | null;
}

const EARTH_RADIUS_KM = 6371;
const MIN_RADIUS_KM = 5;
const MAX_RADIUS_KM = 500;
const DEFAULT_RADIUS_KM = 50;

/**
 * Pure domain policy governing mutual profile compatibility (R3 & D7) and candidate ranking.
 */
export class MatchCompatibilityPolicy {
  static calculateAgeInYearsUtc(birthDate: Date, nowUtc: Date): number {
    let age = nowUtc.getUTCFullYear() - birthDate.getUTCFullYear();
    const currentMonth = nowUtc.getUTCMonth();
    const currentDay = nowUtc.getUTCDate();

    if (
      currentMonth < birthDate.getUTCMonth() ||
      (currentMonth === birthDate.getUTCMonth() && currentDay < birthDate.getUTCDate())
    ) {
      age -= 1;
    }

    return age;
  }

  static haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number): number => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return EARTH_RADIUS_KM * c;
  }

  static computeRoundedDistanceKm(
    caller: Pick<CandidateProfile, 'latitude' | 'longitude'>,
    partner: Pick<CandidateProfile, 'latitude' | 'longitude'>,
  ): number | null {
    if (
      caller.latitude === null ||
      caller.longitude === null ||
      partner.latitude === null ||
      partner.longitude === null
    ) {
      return null;
    }

    return Math.round(
      MatchCompatibilityPolicy.haversineDistanceKm(
        caller.latitude,
        caller.longitude,
        partner.latitude,
        partner.longitude,
      ),
    );
  }

  static resolveLocationFilter(
    caller: Pick<CandidateProfile, 'latitude' | 'longitude' | 'searchRadiusKm'>,
    requestedMode?: LocationFilterMode,
    requestedRadiusKm?: number,
  ): LocationFilterOptions {
    const locationMode: LocationFilterMode = requestedMode ?? 'COUNTRY';

    if (locationMode === 'COUNTRY') {
      return { locationMode: 'COUNTRY', radiusKm: null };
    }

    if (caller.latitude === null || caller.longitude === null) {
      throw new RadiusLocationRequiredError();
    }

    const effectiveRadius = requestedRadiusKm ?? caller.searchRadiusKm ?? DEFAULT_RADIUS_KM;
    if (
      !Number.isInteger(effectiveRadius) ||
      effectiveRadius < MIN_RADIUS_KM ||
      effectiveRadius > MAX_RADIUS_KM
    ) {
      throw new InvalidRadiusError();
    }

    return {
      locationMode: 'RADIUS',
      radiusKm: effectiveRadius,
    };
  }

  static matchesLocation(
    caller: Pick<CandidateProfile, 'countryCode' | 'latitude' | 'longitude'>,
    candidate: Pick<CandidateProfile, 'countryCode' | 'latitude' | 'longitude'>,
    filter: LocationFilterOptions,
  ): boolean {
    if (filter.locationMode === 'COUNTRY') {
      return caller.countryCode.toUpperCase() === candidate.countryCode.toUpperCase();
    }

    if (
      caller.latitude === null ||
      caller.longitude === null ||
      candidate.latitude === null ||
      candidate.longitude === null ||
      filter.radiusKm === null
    ) {
      return false;
    }

    const distance = MatchCompatibilityPolicy.haversineDistanceKm(
      caller.latitude,
      caller.longitude,
      candidate.latitude,
      candidate.longitude,
    );
    return distance <= filter.radiusKm;
  }

  static supportsMode(profileMode: RelationshipMode, targetMode: MatchMode): boolean {
    return profileMode === 'BOTH' || profileMode === targetMode;
  }

  static acceptsGenderForDating(
    seekerSeekingGenders: readonly Gender[],
    targetGender: Gender,
  ): boolean {
    return seekerSeekingGenders.length === 0 || seekerSeekingGenders.includes(targetGender);
  }

  /**
   * Computes mutually valid MatchModes.
   * R3: faithPreference (WITH_FAITH vs WITHOUT_FAITH) NEVER blocks compatibility.
   */
  static resolveCompatibleModes(
    caller: Pick<CandidateProfile, 'relationshipMode' | 'gender' | 'seekingGenders'>,
    candidate: Pick<CandidateProfile, 'relationshipMode' | 'gender' | 'seekingGenders'>,
  ): MatchMode[] {
    const modes: MatchMode[] = [];

    if (
      MatchCompatibilityPolicy.supportsMode(caller.relationshipMode, 'DATING') &&
      MatchCompatibilityPolicy.supportsMode(candidate.relationshipMode, 'DATING') &&
      MatchCompatibilityPolicy.acceptsGenderForDating(caller.seekingGenders, candidate.gender) &&
      MatchCompatibilityPolicy.acceptsGenderForDating(candidate.seekingGenders, caller.gender)
    ) {
      modes.push('DATING');
    }

    if (
      MatchCompatibilityPolicy.supportsMode(caller.relationshipMode, 'FRIENDSHIP') &&
      MatchCompatibilityPolicy.supportsMode(candidate.relationshipMode, 'FRIENDSHIP')
    ) {
      modes.push('FRIENDSHIP');
    }

    return modes;
  }

  static assertDecisionModeCompatible(
    caller: Pick<CandidateProfile, 'relationshipMode' | 'gender' | 'seekingGenders'>,
    target: Pick<CandidateProfile, 'relationshipMode' | 'gender' | 'seekingGenders'>,
    requestedMode: MatchMode,
  ): void {
    const compatibleModes = MatchCompatibilityPolicy.resolveCompatibleModes(caller, target);
    if (!compatibleModes.includes(requestedMode)) {
      throw new IncompatibleMatchModeError();
    }
  }

  static resolveMutualEffectiveMode(
    caller: Pick<CandidateProfile, 'relationshipMode'>,
    target: Pick<CandidateProfile, 'relationshipMode'>,
    callerDecisionMode: MatchMode,
    targetDecisionMode: MatchMode,
  ): MatchMode | null {
    if (callerDecisionMode === targetDecisionMode) {
      return callerDecisionMode;
    }
    if (caller.relationshipMode === 'BOTH' && target.relationshipMode === 'BOTH') {
      return 'FRIENDSHIP';
    }
    return null;
  }

  static matchesMutualAgeRange(
    caller: Pick<CandidateProfile, 'birthDate' | 'ageRangeMin' | 'ageRangeMax'>,
    candidate: Pick<CandidateProfile, 'birthDate' | 'ageRangeMin' | 'ageRangeMax'>,
    nowUtc: Date,
  ): boolean {
    const callerAge = MatchCompatibilityPolicy.calculateAgeInYearsUtc(caller.birthDate, nowUtc);
    const candidateAge = MatchCompatibilityPolicy.calculateAgeInYearsUtc(
      candidate.birthDate,
      nowUtc,
    );

    if (callerAge < 18 || candidateAge < 18) {
      return false;
    }

    const candidateFitsCaller =
      candidateAge >= caller.ageRangeMin && candidateAge <= caller.ageRangeMax;
    const callerFitsCandidate =
      callerAge >= candidate.ageRangeMin && callerAge <= candidate.ageRangeMax;

    return candidateFitsCaller && callerFitsCandidate;
  }

  static isCompatible(
    caller: CandidateProfile,
    candidate: CandidateProfile,
    filter: LocationFilterOptions,
    nowUtc: Date,
  ): boolean {
    if (caller.userId === candidate.userId) {
      return false;
    }

    if (candidate.accountStatus !== 'ACTIVE' || !candidate.isDiscoverable) {
      return false;
    }

    if (MatchCompatibilityPolicy.resolveCompatibleModes(caller, candidate).length === 0) {
      return false;
    }

    if (!MatchCompatibilityPolicy.matchesMutualAgeRange(caller, candidate, nowUtc)) {
      return false;
    }

    if (!MatchCompatibilityPolicy.matchesLocation(caller, candidate, filter)) {
      return false;
    }

    // R3: No filtering on faithPreference — WITH_FAITH and WITHOUT_FAITH can always match.
    return true;
  }

  static rankAndTagCandidates(
    caller: CandidateProfile,
    candidates: readonly CandidateProfile[],
    filter: LocationFilterOptions,
    nowUtc: Date,
    incomingInterestedUserIds?: ReadonlySet<string>,
  ): RankedCandidate[] {
    const callerValues = new Set(caller.values);
    const callerIntentions = new Set(caller.intentions);

    const ranked: RankedCandidate[] = [];

    for (const candidate of candidates) {
      if (!MatchCompatibilityPolicy.isCompatible(caller, candidate, filter, nowUtc)) {
        continue;
      }

      const hasIncomingInterest = incomingInterestedUserIds?.has(candidate.userId) ?? false;
      const sharedValuesCount = candidate.values.filter((v) => callerValues.has(v)).length;
      const sharedIntentionsCount = candidate.intentions.filter((i) =>
        callerIntentions.has(i),
      ).length;
      const sameCity =
        caller.city !== null &&
        candidate.city !== null &&
        caller.city.trim().toLowerCase() === candidate.city.trim().toLowerCase();
      const distanceKm = MatchCompatibilityPolicy.computeRoundedDistanceKm(caller, candidate);

      const reasonTags: string[] = [];
      if (hasIncomingInterest) {
        reasonTags.push('INCOMING_INTEREST');
      }
      if (sharedValuesCount > 0) {
        reasonTags.push('SHARED_VALUES');
      }
      if (sharedIntentionsCount > 0) {
        reasonTags.push('SHARED_INTENTIONS');
      }
      if (sameCity) {
        reasonTags.push('SAME_CITY');
      } else if (distanceKm !== null && distanceKm <= 50) {
        reasonTags.push('NEARBY');
      } else if (caller.countryCode.toUpperCase() === candidate.countryCode.toUpperCase()) {
        reasonTags.push('SAME_COUNTRY');
      }

      const score =
        (hasIncomingInterest ? 1000 : 0) +
        sharedValuesCount * 3 +
        sharedIntentionsCount * 2 +
        (sameCity ? 2 : 0);

      ranked.push({
        candidate,
        score,
        reasonTags,
        distanceKm,
      });
    }

    ranked.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.candidate.userId.localeCompare(b.candidate.userId);
    });

    return ranked;
  }
}
