import { InvalidDeleteConfirmationError } from '../../src/modules/safety/domain/errors/safety.errors';
import { AccountAnonymizer } from '../../src/modules/safety/domain/policies/account-anonymizer';

describe('AccountAnonymizer (Unit)', () => {
  it('accepts exact SUPPRIMER confirmation and rejects invalid variations', () => {
    expect(() => AccountAnonymizer.assertValidConfirmation('SUPPRIMER')).not.toThrow();

    for (const invalid of ['', 'supprimer', 'DELETE', ' SUPPRIMER ', 'Supprimer']) {
      expect(() => AccountAnonymizer.assertValidConfirmation(invalid)).toThrow(
        InvalidDeleteConfirmationError,
      );
    }
  });

  it('produces GDPR-anonymized user values without PII (R4)', () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const now = new Date('2026-11-28T12:00:00.000Z');

    const anonymized = AccountAnonymizer.buildAnonymizedUser(userId, now);

    expect(anonymized.email).toBe(`deleted-${userId}@deleted.oanyeh.local`);
    expect(anonymized.phoneE164).toBeNull();
    expect(anonymized.passwordHash).toBe(AccountAnonymizer.DELETED_PASSWORD_MARKER);
    expect(anonymized.passwordHash.startsWith('$scrypt$')).toBe(false);
    expect(anonymized.birthDate.toISOString()).toBe('1900-01-01T00:00:00.000Z');
    expect(anonymized.status).toBe('DELETED');
    expect(anonymized.emailVerifiedAt).toBeNull();
    expect(anonymized.phoneVerifiedAt).toBeNull();
    expect(anonymized.suspendedUntil).toBeNull();
    expect(anonymized.deletedAt).toEqual(now);
  });

  it('produces GDPR-anonymized profile values and disables discoverability', () => {
    const profile = AccountAnonymizer.buildAnonymizedProfile();

    expect(profile).toEqual({
      displayName: 'Compte supprimé',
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
    });
  });

  it('computes exact age in UTC years across birthday boundaries', () => {
    const birthDate = new Date('1996-05-15T00:00:00.000Z');

    expect(
      AccountAnonymizer.computeAgeInYearsUtc(birthDate, new Date('2026-05-14T23:59:59.999Z')),
    ).toBe(29);
    expect(
      AccountAnonymizer.computeAgeInYearsUtc(birthDate, new Date('2026-05-15T00:00:00.000Z')),
    ).toBe(30);
  });
});
