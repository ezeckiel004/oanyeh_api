import { SafetyExportMapper } from '../../src/modules/safety/application/mappers/safety-export.mapper';
import { SafetyUserDataExportBundle } from '../../src/modules/safety/domain/entities/safety.types';

describe('SafetyExportMapper (Unit)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const now = new Date('2026-11-28T12:00:00.000Z');

  it('maps full bundle including profile, active/revoked consents, ownAnswers and ownMessages', () => {
    const revokedAt = new Date('2026-11-27T09:00:00.000Z');
    const bundle: SafetyUserDataExportBundle = {
      account: {
        id: userId,
        email: 'sarah@exemple.fr',
        passwordHash: 'secret-hash',
        birthDate: new Date('1996-05-15T00:00:00.000Z'),
        role: 'USER',
        status: 'ACTIVE',
        emailVerifiedAt: now,
        phoneVerifiedAt: now,
        createdAt: now,
        hasCompletedProfile: true,
      },
      profile: {
        userId,
        displayName: 'Sarah',
        bio: 'Bio',
        city: 'Lyon',
        countryCode: 'FR',
        hasCoordinates: false,
        searchRadiusKm: null,
        avatarUrl: null,
        gender: 'WOMAN',
        seekingGenders: ['MAN'],
        relationshipMode: 'DATING',
        faithPreference: 'WITH_FAITH',
        intentions: ['SERIOUS'],
        values: ['HONESTY'],
        ageRangeMin: 24,
        ageRangeMax: 36,
        isDiscoverable: true,
        updatedAt: now,
      },
      consents: [
        {
          consentType: 'TERMS_OF_SERVICE',
          policyVersion: '2026-11',
          grantedAt: now,
          revokedAt: null,
        },
        {
          consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
          policyVersion: '2026-11',
          grantedAt: now,
          revokedAt,
        },
      ],
      ownAnswers: [
        {
          journeyId: 'j1',
          tierNumber: 1,
          promptText: 'Question ?',
          selectedOptionLabel: 'Option A',
          textResponse: null,
          submittedAt: now,
        },
      ],
      ownMessages: [
        {
          conversationId: 'c1',
          body: 'Bonjour !',
          createdAt: now,
        },
      ],
    };

    const output = SafetyExportMapper.toOutput(bundle, now);

    expect(output.exportedAt).toBe(now.toISOString());
    expect(output.account.emailVerified).toBe(true);
    expect(output.account.phoneVerified).toBe(true);
    expect(output.profile?.age).toBe(30);
    expect(output.consents).toEqual([
      {
        consentType: 'TERMS_OF_SERVICE',
        policyVersion: '2026-11',
        granted: true,
        grantedAt: now.toISOString(),
        revokedAt: null,
      },
      {
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        granted: false,
        grantedAt: now.toISOString(),
        revokedAt: revokedAt.toISOString(),
      },
    ]);
    expect(output.ownAnswers).toHaveLength(1);
    expect(output.ownMessages).toHaveLength(1);
  });

  it('maps bundle with null profile', () => {
    const bundle: SafetyUserDataExportBundle = {
      account: {
        id: userId,
        email: 'sarah@exemple.fr',
        passwordHash: 'secret',
        birthDate: new Date('1996-05-15T00:00:00.000Z'),
        role: 'USER',
        status: 'ACTIVE',
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        createdAt: now,
        hasCompletedProfile: false,
      },
      profile: null,
      consents: [],
      ownAnswers: [],
      ownMessages: [],
    };

    const output = SafetyExportMapper.toOutput(bundle, now);
    expect(output.profile).toBeNull();
    expect(output.account.emailVerified).toBe(false);
    expect(output.account.phoneVerified).toBe(false);
  });
});
