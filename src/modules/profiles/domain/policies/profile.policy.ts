import { ValidationDomainError } from '../../../../shared/domain/domain-error';
import {
  AccountStatus,
  ConsentType,
  FaithPreference,
  GENDERS,
  Gender,
  MANDATORY_DISCOVERY_CONSENTS,
} from '../entities/profile-types';
import { FaithConsentRequiredError } from '../errors/profile.errors';
import { VALID_INTENTION_KEYS, VALID_VALUE_KEYS } from '../reference/profile-reference-data';
import { AgeRange } from '../value-objects/age-range.vo';

export class ProfilePolicy {
  static readonly MIN_INTENTIONS = 1;
  static readonly MAX_INTENTIONS = 3;
  static readonly MIN_VALUES = 1;
  static readonly MAX_VALUES = 5;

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

  static assertCanUseFaithPreference(
    faithPreference: FaithPreference,
    activeConsentTypes: ReadonlySet<ConsentType>,
  ): void {
    if (
      faithPreference === 'WITH_FAITH' &&
      !activeConsentTypes.has('SENSITIVE_DATA_FAITH_AND_VALUES')
    ) {
      throw new FaithConsentRequiredError();
    }
  }

  static hasMandatoryDiscoveryConsents(activeConsentTypes: ReadonlySet<ConsentType>): boolean {
    return MANDATORY_DISCOVERY_CONSENTS.every((consent) => activeConsentTypes.has(consent));
  }

  static isMandatoryDiscoveryConsent(consentType: ConsentType): boolean {
    return MANDATORY_DISCOVERY_CONSENTS.includes(consentType);
  }

  static resolveDiscoverable(
    requestedDiscoverable: boolean,
    accountStatus: AccountStatus,
    activeConsentTypes: ReadonlySet<ConsentType>,
  ): boolean {
    if (!requestedDiscoverable) {
      return false;
    }
    if (accountStatus !== 'ACTIVE') {
      return false;
    }
    return ProfilePolicy.hasMandatoryDiscoveryConsents(activeConsentTypes);
  }

  static validateAgeRange(min: number, max: number): AgeRange {
    return AgeRange.create(min, max);
  }

  static validateIntentions(rawIntentions: readonly string[]): string[] {
    const normalized = Array.from(new Set(rawIntentions.map((item) => item.trim())));
    if (
      normalized.length < ProfilePolicy.MIN_INTENTIONS ||
      normalized.length > ProfilePolicy.MAX_INTENTIONS
    ) {
      throw new ValidationDomainError(
        `Vous devez sélectionner entre ${ProfilePolicy.MIN_INTENTIONS} et ${ProfilePolicy.MAX_INTENTIONS} intentions.`,
      );
    }

    for (const key of normalized) {
      if (!VALID_INTENTION_KEYS.has(key)) {
        throw new ValidationDomainError(`Intention inconnue dans le référentiel : ${key}.`);
      }
    }

    return normalized;
  }

  static validateValues(rawValues: readonly string[]): string[] {
    const normalized = Array.from(new Set(rawValues.map((item) => item.trim())));
    if (
      normalized.length < ProfilePolicy.MIN_VALUES ||
      normalized.length > ProfilePolicy.MAX_VALUES
    ) {
      throw new ValidationDomainError(
        `Vous devez sélectionner entre ${ProfilePolicy.MIN_VALUES} et ${ProfilePolicy.MAX_VALUES} valeurs.`,
      );
    }

    for (const key of normalized) {
      if (!VALID_VALUE_KEYS.has(key)) {
        throw new ValidationDomainError(`Valeur inconnue dans le référentiel : ${key}.`);
      }
    }

    return normalized;
  }

  static validateSeekingGenders(seekingGenders: readonly Gender[]): Gender[] {
    const allowed = new Set<string>(GENDERS);
    const normalized = Array.from(new Set(seekingGenders));
    for (const gender of normalized) {
      if (!allowed.has(gender)) {
        throw new ValidationDomainError(`Genre recherché invalide : ${gender}.`);
      }
    }
    return normalized;
  }
}
