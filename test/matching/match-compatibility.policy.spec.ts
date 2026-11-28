import { CandidateProfile } from '../../src/modules/matching/domain/entities/matching-types';
import {
  IncompatibleMatchModeError,
  InvalidRadiusError,
  RadiusLocationRequiredError,
} from '../../src/modules/matching/domain/errors/matching.errors';
import { MatchCompatibilityPolicy } from '../../src/modules/matching/domain/policies/match-compatibility.policy';

function buildCandidate(overrides: Partial<CandidateProfile> = {}): CandidateProfile {
  return {
    userId: overrides.userId ?? '11111111-1111-4111-8111-111111111111',
    displayName: overrides.displayName ?? 'Sarah',
    bio: overrides.bio ?? 'Bio',
    city: overrides.city ?? 'Paris',
    countryCode: overrides.countryCode ?? 'FR',
    latitude: overrides.latitude !== undefined ? overrides.latitude : 48.8566,
    longitude: overrides.longitude !== undefined ? overrides.longitude : 2.3522,
    searchRadiusKm: overrides.searchRadiusKm !== undefined ? overrides.searchRadiusKm : null,
    avatarUrl: overrides.avatarUrl ?? null,
    birthDate: overrides.birthDate ?? new Date('1996-05-15T00:00:00.000Z'),
    gender: overrides.gender ?? 'WOMAN',
    seekingGenders: overrides.seekingGenders ?? ['MAN'],
    relationshipMode: overrides.relationshipMode ?? 'DATING',
    faithPreference: overrides.faithPreference ?? 'WITHOUT_FAITH',
    intentions: overrides.intentions ?? ['SERIOUS_RELATIONSHIP'],
    values: overrides.values ?? ['HONESTY', 'KINDNESS'],
    ageRangeMin: overrides.ageRangeMin ?? 22,
    ageRangeMax: overrides.ageRangeMax ?? 40,
    isDiscoverable: overrides.isDiscoverable ?? true,
    accountStatus: overrides.accountStatus ?? 'ACTIVE',
  };
}

describe('MatchCompatibilityPolicy (R3 & D7)', () => {
  const nowUtc = new Date('2026-11-28T12:00:00.000Z');
  const countryFilter = { locationMode: 'COUNTRY' as const, radiusKm: null };

  it('R3: allows WITHOUT_FAITH and WITH_FAITH profiles to match without restriction', () => {
    const sarah = buildCandidate({
      userId: 'u-sarah',
      gender: 'WOMAN',
      seekingGenders: ['MAN'],
      faithPreference: 'WITHOUT_FAITH',
      relationshipMode: 'DATING',
    });
    const david = buildCandidate({
      userId: 'u-david',
      gender: 'MAN',
      seekingGenders: ['WOMAN'],
      faithPreference: 'WITH_FAITH',
      relationshipMode: 'DATING',
    });

    expect(MatchCompatibilityPolicy.isCompatible(sarah, david, countryFilter, nowUtc)).toBe(true);
    expect(MatchCompatibilityPolicy.isCompatible(david, sarah, countryFilter, nowUtc)).toBe(true);
    expect(MatchCompatibilityPolicy.resolveCompatibleModes(sarah, david)).toEqual(['DATING']);
  });

  it('filters out self, non-discoverable, inactive, incompatible modes, seekingGenders, and mutual age ranges', () => {
    const sarah = buildCandidate({
      userId: 'u-sarah',
      gender: 'WOMAN',
      seekingGenders: ['MAN'],
      relationshipMode: 'DATING',
      ageRangeMin: 25,
      ageRangeMax: 35,
    });

    // Self
    expect(MatchCompatibilityPolicy.isCompatible(sarah, sarah, countryFilter, nowUtc)).toBe(false);

    // Non-discoverable or suspended
    expect(
      MatchCompatibilityPolicy.isCompatible(
        sarah,
        buildCandidate({ userId: 'u-2', gender: 'MAN', seekingGenders: [], isDiscoverable: false }),
        countryFilter,
        nowUtc,
      ),
    ).toBe(false);
    expect(
      MatchCompatibilityPolicy.isCompatible(
        sarah,
        buildCandidate({
          userId: 'u-3',
          gender: 'MAN',
          seekingGenders: [],
          accountStatus: 'SUSPENDED',
        }),
        countryFilter,
        nowUtc,
      ),
    ).toBe(false);

    // Relationship mode mismatch (DATING vs FRIENDSHIP)
    expect(
      MatchCompatibilityPolicy.isCompatible(
        sarah,
        buildCandidate({ userId: 'u-4', gender: 'MAN', relationshipMode: 'FRIENDSHIP' }),
        countryFilter,
        nowUtc,
      ),
    ).toBe(false);

    // Gender mismatch in DATING
    expect(
      MatchCompatibilityPolicy.isCompatible(
        sarah,
        buildCandidate({ userId: 'u-5', gender: 'WOMAN', seekingGenders: ['MAN'] }),
        countryFilter,
        nowUtc,
      ),
    ).toBe(false);

    // FRIENDSHIP mode ignores seekingGenders
    const friendA = buildCandidate({
      userId: 'u-fa',
      gender: 'WOMAN',
      seekingGenders: ['MAN'],
      relationshipMode: 'FRIENDSHIP',
    });
    const friendB = buildCandidate({
      userId: 'u-fb',
      gender: 'WOMAN',
      seekingGenders: ['MAN'],
      relationshipMode: 'BOTH',
    });
    expect(MatchCompatibilityPolicy.resolveCompatibleModes(friendA, friendB)).toEqual([
      'FRIENDSHIP',
    ]);

    // Mutual age range mismatch & underage (< 18)
    expect(
      MatchCompatibilityPolicy.isCompatible(
        sarah,
        buildCandidate({
          userId: 'u-6',
          gender: 'MAN',
          seekingGenders: [],
          birthDate: new Date('1985-01-01T00:00:00.000Z'), // 41 > 35
        }),
        countryFilter,
        nowUtc,
      ),
    ).toBe(false);
    expect(
      MatchCompatibilityPolicy.isCompatible(
        sarah,
        buildCandidate({
          userId: 'u-7',
          gender: 'MAN',
          seekingGenders: [],
          ageRangeMin: 35, // Sarah is 30 < 35
          ageRangeMax: 45,
        }),
        countryFilter,
        nowUtc,
      ),
    ).toBe(false);
    expect(
      MatchCompatibilityPolicy.isCompatible(
        sarah,
        buildCandidate({
          userId: 'u-8',
          gender: 'MAN',
          seekingGenders: [],
          birthDate: new Date('2010-01-01T00:00:00.000Z'), // underage
        }),
        countryFilter,
        nowUtc,
      ),
    ).toBe(false);
  });

  it('calculates age accurately around birthdays in UTC', () => {
    expect(
      MatchCompatibilityPolicy.calculateAgeInYearsUtc(new Date('1996-11-29T00:00:00.000Z'), nowUtc),
    ).toBe(29);
    expect(
      MatchCompatibilityPolicy.calculateAgeInYearsUtc(new Date('1996-11-28T00:00:00.000Z'), nowUtc),
    ).toBe(30);
  });

  it('D7: filters by COUNTRY by default and supports optional RADIUS via Haversine', () => {
    const parisCaller = buildCandidate({
      userId: 'u-paris',
      countryCode: 'FR',
      latitude: 48.8566,
      longitude: 2.3522,
      searchRadiusKm: 30,
      gender: 'WOMAN',
      seekingGenders: [],
    });

    const versailles = buildCandidate({
      userId: 'u-versailles',
      city: 'Versailles',
      countryCode: 'FR',
      latitude: 48.8014,
      longitude: 2.1301, // ~17 km from Paris
      gender: 'MAN',
      seekingGenders: [],
    });

    const lyon = buildCandidate({
      userId: 'u-lyon',
      city: 'Lyon',
      countryCode: 'FR',
      latitude: 45.764,
      longitude: 4.8357, // ~392 km from Paris
      gender: 'MAN',
      seekingGenders: [],
    });

    const brussels = buildCandidate({
      userId: 'u-brussels',
      city: 'Bruxelles',
      countryCode: 'BE',
      latitude: 50.8503,
      longitude: 4.3517, // ~264 km from Paris
      gender: 'MAN',
      seekingGenders: [],
    });

    const noCoords = buildCandidate({
      userId: 'u-nocoords',
      countryCode: 'FR',
      latitude: null,
      longitude: null,
      gender: 'MAN',
      seekingGenders: [],
    });

    // Default COUNTRY filter
    const defaultFilter = MatchCompatibilityPolicy.resolveLocationFilter(parisCaller);
    expect(defaultFilter).toEqual({ locationMode: 'COUNTRY', radiusKm: null });
    expect(MatchCompatibilityPolicy.isCompatible(parisCaller, lyon, defaultFilter, nowUtc)).toBe(
      true,
    );
    expect(
      MatchCompatibilityPolicy.isCompatible(parisCaller, noCoords, defaultFilter, nowUtc),
    ).toBe(true);
    expect(
      MatchCompatibilityPolicy.isCompatible(parisCaller, brussels, defaultFilter, nowUtc),
    ).toBe(false);

    // RADIUS filter 30 km (from caller.searchRadiusKm)
    const radius30 = MatchCompatibilityPolicy.resolveLocationFilter(parisCaller, 'RADIUS');
    expect(radius30).toEqual({ locationMode: 'RADIUS', radiusKm: 30 });
    expect(MatchCompatibilityPolicy.isCompatible(parisCaller, versailles, radius30, nowUtc)).toBe(
      true,
    );
    expect(MatchCompatibilityPolicy.isCompatible(parisCaller, lyon, radius30, nowUtc)).toBe(false);
    expect(MatchCompatibilityPolicy.isCompatible(parisCaller, noCoords, radius30, nowUtc)).toBe(
      false,
    );

    // RADIUS filter 300 km allows Brussels
    const radius300 = MatchCompatibilityPolicy.resolveLocationFilter(parisCaller, 'RADIUS', 300);
    expect(MatchCompatibilityPolicy.isCompatible(parisCaller, brussels, radius300, nowUtc)).toBe(
      true,
    );

    // Rounded distanceKm is null if missing coords, integer otherwise
    expect(
      MatchCompatibilityPolicy.computeRoundedDistanceKm(parisCaller, versailles),
    ).toBeGreaterThan(10);
    expect(MatchCompatibilityPolicy.computeRoundedDistanceKm(parisCaller, noCoords)).toBeNull();

    // Missing caller coordinates or invalid radius throws
    expect(() => MatchCompatibilityPolicy.resolveLocationFilter(noCoords, 'RADIUS', 20)).toThrow(
      RadiusLocationRequiredError,
    );
    expect(() => MatchCompatibilityPolicy.resolveLocationFilter(parisCaller, 'RADIUS', 2)).toThrow(
      InvalidRadiusError,
    );
    expect(() =>
      MatchCompatibilityPolicy.resolveLocationFilter(parisCaller, 'RADIUS', 501),
    ).toThrow(InvalidRadiusError);
  });

  it('validates assertDecisionModeCompatible and ranks candidates with reasonTags', () => {
    const sarah = buildCandidate({
      userId: 'u-sarah',
      city: 'Paris',
      relationshipMode: 'DATING',
      gender: 'WOMAN',
      seekingGenders: ['MAN'],
      values: ['HONESTY', 'KINDNESS'],
      intentions: ['SERIOUS_RELATIONSHIP'],
    });

    const lowMatch = buildCandidate({
      userId: 'u-b-low',
      city: 'Marseille',
      latitude: 43.2965,
      longitude: 5.3698,
      relationshipMode: 'BOTH',
      gender: 'MAN',
      seekingGenders: [],
      values: ['HUMOR'],
      intentions: ['DEEP_FRIENDSHIP'],
    });

    const highMatch = buildCandidate({
      userId: 'u-a-high',
      city: 'Paris',
      relationshipMode: 'DATING',
      gender: 'MAN',
      seekingGenders: ['WOMAN'],
      values: ['HONESTY', 'KINDNESS'],
      intentions: ['SERIOUS_RELATIONSHIP'],
    });

    const nearbyMatch = buildCandidate({
      userId: 'u-c-nearby',
      city: 'Boulogne',
      latitude: 48.8397,
      longitude: 2.2399,
      relationshipMode: 'DATING',
      gender: 'MAN',
      seekingGenders: ['WOMAN'],
      values: ['HONESTY'],
      intentions: ['DEEP_FRIENDSHIP'],
    });

    expect(() =>
      MatchCompatibilityPolicy.assertDecisionModeCompatible(sarah, highMatch, 'DATING'),
    ).not.toThrow();
    expect(() =>
      MatchCompatibilityPolicy.assertDecisionModeCompatible(sarah, highMatch, 'FRIENDSHIP'),
    ).toThrow(IncompatibleMatchModeError);

    const ranked = MatchCompatibilityPolicy.rankAndTagCandidates(
      sarah,
      [lowMatch, nearbyMatch, highMatch],
      countryFilter,
      nowUtc,
    );

    expect(ranked.map((r) => r.candidate.userId)).toEqual(['u-a-high', 'u-c-nearby', 'u-b-low']);
    expect(ranked[0].reasonTags).toEqual(['SHARED_VALUES', 'SHARED_INTENTIONS', 'SAME_CITY']);
    expect(ranked[1].reasonTags).toEqual(['SHARED_VALUES', 'NEARBY']);
    expect(ranked[2].reasonTags).toEqual(['SAME_COUNTRY']);
  });
});
