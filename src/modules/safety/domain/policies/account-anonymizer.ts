import { AnonymizedProfileValues, AnonymizedUserValues } from '../entities/safety.types';
import { InvalidDeleteConfirmationError } from '../errors/safety.errors';

/**
 * Pure domain service producing GDPR-compliant anonymized user and profile payloads (R4).
 */
export class AccountAnonymizer {
  static readonly REQUIRED_CONFIRMATION_TEXT = 'SUPPRIMER';
  static readonly DELETED_PASSWORD_MARKER = '!DELETED_ACCOUNT!';
  static readonly ANONYMIZED_DISPLAY_NAME = 'Compte supprimé';
  static readonly ANONYMIZED_BIRTH_DATE_ISO = '1900-01-01T00:00:00.000Z';

  static assertValidConfirmation(confirmationText: string): void {
    if (confirmationText !== AccountAnonymizer.REQUIRED_CONFIRMATION_TEXT) {
      throw new InvalidDeleteConfirmationError();
    }
  }

  static buildAnonymizedUser(userId: string, now: Date): AnonymizedUserValues {
    return {
      email: `deleted-${userId}@deleted.oanyeh.local`,
      phoneE164: null,
      passwordHash: AccountAnonymizer.DELETED_PASSWORD_MARKER,
      birthDate: new Date(AccountAnonymizer.ANONYMIZED_BIRTH_DATE_ISO),
      status: 'DELETED',
      emailVerifiedAt: null,
      phoneVerifiedAt: null,
      suspendedUntil: null,
      deletedAt: now,
    };
  }

  static buildAnonymizedProfile(): AnonymizedProfileValues {
    return {
      displayName: AccountAnonymizer.ANONYMIZED_DISPLAY_NAME,
      bio: null,
      city: null,
      latitude: null,
      longitude: null,
      searchRadiusKm: null,
      avatarUrl: null,
      seekingGenders: [],
      intentions: [],
      values: [],
      isDiscoverable: false,
    };
  }

  static computeAgeInYearsUtc(birthDate: Date, nowUtc: Date): number {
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
}
