import { ValidationDomainError } from '../../src/shared/domain/domain-error';
import { ConsentType } from '../../src/modules/profiles/domain/entities/profile-types';
import { FaithConsentRequiredError } from '../../src/modules/profiles/domain/errors/profile.errors';
import { ProfilePolicy } from '../../src/modules/profiles/domain/policies/profile.policy';
import { CountryCode } from '../../src/modules/profiles/domain/value-objects/country-code.vo';
import { DisplayName } from '../../src/modules/profiles/domain/value-objects/display-name.vo';
import { GeoLocation } from '../../src/modules/profiles/domain/value-objects/geo-location.vo';

describe('ProfilePolicy & Value Objects', () => {
  describe('R3 — Spiritual option & SENSITIVE_DATA_FAITH_AND_VALUES consent', () => {
    it('allows WITHOUT_FAITH without spiritual consent', () => {
      const consents = new Set<ConsentType>([
        'TERMS_OF_SERVICE',
        'PRIVACY_POLICY',
        'AGE_DECLARATION_18_PLUS',
      ]);

      expect(() =>
        ProfilePolicy.assertCanUseFaithPreference('WITHOUT_FAITH', consents),
      ).not.toThrow();
    });

    it('rejects WITH_FAITH with FaithConsentRequiredError (403 CONSENT_REQUIRED) when consent is missing', () => {
      const consents = new Set<ConsentType>([
        'TERMS_OF_SERVICE',
        'PRIVACY_POLICY',
        'AGE_DECLARATION_18_PLUS',
      ]);

      try {
        ProfilePolicy.assertCanUseFaithPreference('WITH_FAITH', consents);
        fail('Expected FaithConsentRequiredError');
      } catch (error) {
        expect(error).toBeInstanceOf(FaithConsentRequiredError);
        const domainError = error as FaithConsentRequiredError;
        expect(domainError.statusCode).toBe(403);
        expect(domainError.errorCode).toBe('CONSENT_REQUIRED');
      }
    });

    it('allows WITH_FAITH when SENSITIVE_DATA_FAITH_AND_VALUES is active', () => {
      const consents = new Set<ConsentType>(['SENSITIVE_DATA_FAITH_AND_VALUES']);

      expect(() => ProfilePolicy.assertCanUseFaithPreference('WITH_FAITH', consents)).not.toThrow();
    });
  });

  describe('R4 — Mandatory consents & isDiscoverable resolution', () => {
    const allMandatory = new Set<ConsentType>([
      'TERMS_OF_SERVICE',
      'PRIVACY_POLICY',
      'AGE_DECLARATION_18_PLUS',
    ]);

    it('returns true only when requested, ACTIVE, and all 3 mandatory consents are active', () => {
      expect(ProfilePolicy.resolveDiscoverable(true, 'ACTIVE', allMandatory)).toBe(true);
    });

    it('returns false when requestedDiscoverable is false', () => {
      expect(ProfilePolicy.resolveDiscoverable(false, 'ACTIVE', allMandatory)).toBe(false);
    });

    it('returns false when account status is not ACTIVE', () => {
      expect(ProfilePolicy.resolveDiscoverable(true, 'PENDING_VERIFICATION', allMandatory)).toBe(
        false,
      );
      expect(ProfilePolicy.resolveDiscoverable(true, 'SUSPENDED', allMandatory)).toBe(false);
    });

    it('returns false if any mandatory consent is missing', () => {
      const missingPrivacy = new Set<ConsentType>(['TERMS_OF_SERVICE', 'AGE_DECLARATION_18_PLUS']);
      expect(ProfilePolicy.resolveDiscoverable(true, 'ACTIVE', missingPrivacy)).toBe(false);

      const onlyFaith = new Set<ConsentType>(['SENSITIVE_DATA_FAITH_AND_VALUES']);
      expect(ProfilePolicy.resolveDiscoverable(true, 'ACTIVE', onlyFaith)).toBe(false);
    });
  });

  describe('Age range & UTC age computation (>= 18)', () => {
    it('rejects ageRangeMin < 18, ageRangeMax > 99, min > max, or non-integers', () => {
      expect(() => ProfilePolicy.validateAgeRange(17, 35)).toThrow(ValidationDomainError);
      expect(() => ProfilePolicy.validateAgeRange(20, 100)).toThrow(ValidationDomainError);
      expect(() => ProfilePolicy.validateAgeRange(40, 30)).toThrow(ValidationDomainError);
      expect(() => ProfilePolicy.validateAgeRange(20.5, 30)).toThrow(ValidationDomainError);
    });

    it('accepts valid age ranges including boundary 18..99 and equal bounds', () => {
      const full = ProfilePolicy.validateAgeRange(18, 99);
      expect(full.min).toBe(18);
      expect(full.max).toBe(99);

      const same = ProfilePolicy.validateAgeRange(28, 28);
      expect(same.min).toBe(28);
      expect(same.max).toBe(28);
    });

    it('computes age accurately in UTC on birthday boundary', () => {
      const birthDate = new Date('2000-06-15T00:00:00.000Z');
      const dayBefore = new Date('2026-06-14T23:59:59.999Z');
      const exactDay = new Date('2026-06-15T00:00:00.000Z');
      const monthBefore = new Date('2026-05-20T00:00:00.000Z');
      const monthAfter = new Date('2026-07-01T00:00:00.000Z');

      expect(ProfilePolicy.calculateAgeInYearsUtc(birthDate, dayBefore)).toBe(25);
      expect(ProfilePolicy.calculateAgeInYearsUtc(birthDate, monthBefore)).toBe(25);
      expect(ProfilePolicy.calculateAgeInYearsUtc(birthDate, exactDay)).toBe(26);
      expect(ProfilePolicy.calculateAgeInYearsUtc(birthDate, monthAfter)).toBe(26);
    });
  });

  describe('Intentions, values, seekingGenders & value objects', () => {
    it('validates and deduplicates intentions (1..3), values (1..5), and seekingGenders', () => {
      expect(
        ProfilePolicy.validateIntentions(['SERIOUS_RELATIONSHIP', 'SERIOUS_RELATIONSHIP']),
      ).toEqual(['SERIOUS_RELATIONSHIP']);
      expect(() => ProfilePolicy.validateIntentions([])).toThrow(ValidationDomainError);
      expect(() =>
        ProfilePolicy.validateIntentions([
          'SERIOUS_RELATIONSHIP',
          'LIFE_PARTNER',
          'MARRIAGE',
          'DEEP_FRIENDSHIP',
        ]),
      ).toThrow(ValidationDomainError);
      expect(() => ProfilePolicy.validateIntentions(['UNKNOWN_INTENTION'])).toThrow(
        ValidationDomainError,
      );

      expect(ProfilePolicy.validateValues(['HONESTY', 'KINDNESS'])).toEqual([
        'HONESTY',
        'KINDNESS',
      ]);
      expect(() => ProfilePolicy.validateValues([])).toThrow(ValidationDomainError);
      expect(() =>
        ProfilePolicy.validateValues([
          'HONESTY',
          'KINDNESS',
          'RESPECT',
          'LOYALTY',
          'FAMILY',
          'EMPATHY',
        ]),
      ).toThrow(ValidationDomainError);
      expect(() => ProfilePolicy.validateValues(['UNKNOWN_VALUE'])).toThrow(ValidationDomainError);

      expect(ProfilePolicy.validateSeekingGenders(['MAN', 'MAN', 'WOMAN'])).toEqual([
        'MAN',
        'WOMAN',
      ]);
      expect(() => ProfilePolicy.validateSeekingGenders(['INVALID_GENDER' as never])).toThrow(
        ValidationDomainError,
      );
      expect(ProfilePolicy.isMandatoryDiscoveryConsent('TERMS_OF_SERVICE')).toBe(true);
      expect(ProfilePolicy.isMandatoryDiscoveryConsent('AI_SUMMARY_PROCESSING')).toBe(false);
    });

    it('validates DisplayName, CountryCode and GeoLocation invariants', () => {
      expect(DisplayName.create('  Sarah  ').value).toBe('Sarah');
      expect(() => DisplayName.create('A')).toThrow(ValidationDomainError);
      expect(() => DisplayName.create('A'.repeat(41))).toThrow(ValidationDomainError);

      expect(CountryCode.create('fr').value).toBe('FR');
      expect(() => CountryCode.create('FRA')).toThrow(ValidationDomainError);
      expect(() => CountryCode.create('1A')).toThrow(ValidationDomainError);

      expect(() =>
        GeoLocation.create({ latitude: 45.76, longitude: null, searchRadiusKm: 50 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: null, longitude: 4.83, searchRadiusKm: 50 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: -91, longitude: 4.83, searchRadiusKm: 50 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: 91, longitude: 4.83, searchRadiusKm: 50 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: Number.NaN, longitude: 4.83, searchRadiusKm: 50 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: 45.76, longitude: -181, searchRadiusKm: 50 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: 45.76, longitude: 181, searchRadiusKm: 50 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({
          latitude: 45.76,
          longitude: Number.POSITIVE_INFINITY,
          searchRadiusKm: 50,
        }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: 45.76, longitude: 4.83, searchRadiusKm: 4 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: 45.76, longitude: 4.83, searchRadiusKm: 501 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: 45.76, longitude: 4.83, searchRadiusKm: 12.5 }),
      ).toThrow(ValidationDomainError);
      expect(() =>
        GeoLocation.create({ latitude: null, longitude: null, searchRadiusKm: null }),
      ).not.toThrow();
      expect(() =>
        GeoLocation.create({ latitude: 45.76, longitude: 4.83, searchRadiusKm: 50 }),
      ).not.toThrow();
    });
  });
});
