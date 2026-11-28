import { ValidationDomainError } from '../../src/shared/domain/domain-error';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { GetMyProfileUseCase } from '../../src/modules/profiles/application/use-cases/get-my-profile.use-case';
import { ListConsentsUseCase } from '../../src/modules/profiles/application/use-cases/list-consents.use-case';
import { RecordConsentUseCase } from '../../src/modules/profiles/application/use-cases/record-consent.use-case';
import { UpsertMyProfileUseCase } from '../../src/modules/profiles/application/use-cases/upsert-my-profile.use-case';
import { ProfileConsent } from '../../src/modules/profiles/domain/entities/profile-consent.entity';
import { ProfileUserAccount } from '../../src/modules/profiles/domain/entities/profile-user-account';
import { UserProfile } from '../../src/modules/profiles/domain/entities/user-profile.entity';
import {
  ProfileNotFoundError,
  ProfileUserNotFoundError,
} from '../../src/modules/profiles/domain/errors/profile.errors';
import { IProfileConsentRepository } from '../../src/modules/profiles/domain/ports/profile-consent.repository.port';
import { IProfileUserReader } from '../../src/modules/profiles/domain/ports/profile-user-reader.port';
import { IProfilesUnitOfWork } from '../../src/modules/profiles/domain/ports/profiles-unit-of-work.port';
import { IUserProfileRepository } from '../../src/modules/profiles/domain/ports/user-profile.repository.port';

describe('Profiles Application Use Cases (unit)', () => {
  const USER_ID = '11111111-1111-4111-8111-111111111111';
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');
  const clock: IClock = {
    now: () => new Date(fixedNow.getTime()),
    todayUtcDateString: () => '2026-11-28',
  };

  let idSeq = 0;
  const idGenerator: IIdGenerator = {
    nextUuid: () => {
      idSeq += 1;
      return `00000000-0000-4000-8000-${String(idSeq).padStart(12, '0')}`;
    },
  };

  const activeUser: ProfileUserAccount = {
    id: USER_ID,
    birthDate: new Date('1996-05-14T00:00:00.000Z'),
    status: 'ACTIVE',
  };

  function createConsent(
    overrides: Partial<{
      id: string;
      userId: string;
      consentType: ProfileConsent['consentType'];
      policyVersion: string;
      grantedAt: Date;
      revokedAt: Date | null;
    }> = {},
  ): ProfileConsent {
    return ProfileConsent.create({
      id: overrides.id ?? 'c-1',
      userId: overrides.userId ?? USER_ID,
      consentType: overrides.consentType ?? 'TERMS_OF_SERVICE',
      policyVersion: overrides.policyVersion ?? '2026-11',
      grantedAt: overrides.grantedAt ?? new Date('2026-11-01T10:00:00.000Z'),
      revokedAt: overrides.revokedAt !== undefined ? overrides.revokedAt : null,
    });
  }

  function createProfile(
    overrides: Partial<{
      faithPreference: 'WITH_FAITH' | 'WITHOUT_FAITH';
      isDiscoverable: boolean;
    }> = {},
  ): UserProfile {
    return UserProfile.create({
      userId: USER_ID,
      displayName: 'Sarah',
      bio: null,
      city: null,
      countryCode: 'FR',
      latitude: null,
      longitude: null,
      searchRadiusKm: null,
      avatarUrl: null,
      gender: 'WOMAN',
      seekingGenders: ['MAN'],
      relationshipMode: 'DATING',
      faithPreference: overrides.faithPreference ?? 'WITHOUT_FAITH',
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY'],
      ageRangeMin: 22,
      ageRangeMax: 38,
      isDiscoverable: overrides.isDiscoverable ?? true,
      createdAt: fixedNow,
      updatedAt: fixedNow,
    });
  }

  beforeEach(() => {
    idSeq = 0;
  });

  describe('GetMyProfileUseCase', () => {
    it('throws ProfileUserNotFoundError when user does not exist', async () => {
      const profiles = { findByUserId: jest.fn() } as unknown as IUserProfileRepository;
      const userReader: IProfileUserReader = { findById: jest.fn().mockResolvedValue(null) };
      const useCase = new GetMyProfileUseCase(profiles, userReader, clock);

      await expect(useCase.execute({ userId: USER_ID })).rejects.toThrow(ProfileUserNotFoundError);
      expect(profiles.findByUserId).not.toHaveBeenCalled();
    });

    it('throws ProfileNotFoundError when profile does not exist', async () => {
      const profiles = {
        findByUserId: jest.fn().mockResolvedValue(null),
      } as unknown as IUserProfileRepository;
      const userReader: IProfileUserReader = {
        findById: jest.fn().mockResolvedValue(activeUser),
      };
      const useCase = new GetMyProfileUseCase(profiles, userReader, clock);

      await expect(useCase.execute({ userId: USER_ID })).rejects.toThrow(ProfileNotFoundError);
    });
  });

  describe('UpsertMyProfileUseCase', () => {
    const baseInput = {
      userId: USER_ID,
      displayName: 'Sarah',
      bio: null,
      city: null,
      countryCode: 'FR',
      latitude: null,
      longitude: null,
      searchRadiusKm: null,
      avatarUrl: null,
      gender: 'WOMAN' as const,
      seekingGenders: ['MAN' as const],
      relationshipMode: 'DATING' as const,
      faithPreference: 'WITHOUT_FAITH' as const,
      intentions: ['SERIOUS_RELATIONSHIP'],
      values: ['HONESTY'],
      ageRangeMin: 22,
      ageRangeMax: 38,
      isDiscoverable: true,
    };

    it('throws ProfileUserNotFoundError when user does not exist', async () => {
      const profiles = { upsert: jest.fn() } as unknown as IUserProfileRepository;
      const consents = { findActiveByUserId: jest.fn() } as unknown as IProfileConsentRepository;
      const userReader: IProfileUserReader = { findById: jest.fn().mockResolvedValue(null) };
      const useCase = new UpsertMyProfileUseCase(profiles, consents, userReader, clock);

      await expect(useCase.execute(baseInput)).rejects.toThrow(ProfileUserNotFoundError);
      expect(profiles.upsert).not.toHaveBeenCalled();
    });

    it('normalizes whitespace-only optional texts to null and preserves trimmed texts', async () => {
      const profiles = {
        upsert: jest.fn().mockImplementation(async (input) =>
          UserProfile.create({
            ...input,
            createdAt: fixedNow,
            updatedAt: fixedNow,
          }),
        ),
      } as unknown as IUserProfileRepository;
      const consents: IProfileConsentRepository = {
        findAllByUserId: jest.fn(),
        findActiveByUserId: jest
          .fn()
          .mockResolvedValue([
            createConsent({ consentType: 'TERMS_OF_SERVICE' }),
            createConsent({ consentType: 'PRIVACY_POLICY' }),
            createConsent({ consentType: 'AGE_DECLARATION_18_PLUS' }),
          ]),
        findByUserIdAndType: jest.fn(),
        revokeActiveByType: jest.fn(),
        create: jest.fn(),
      };
      const userReader: IProfileUserReader = { findById: jest.fn().mockResolvedValue(activeUser) };
      const useCase = new UpsertMyProfileUseCase(profiles, consents, userReader, clock);

      const blankRes = await useCase.execute({
        ...baseInput,
        bio: '    ',
        city: '\t\n',
        avatarUrl: ' ',
      });
      expect(blankRes.bio).toBeNull();
      expect(blankRes.city).toBeNull();
      expect(blankRes.avatarUrl).toBeNull();

      const trimmedRes = await useCase.execute({
        ...baseInput,
        bio: '  Bonjour  ',
        city: '  Paris  ',
        avatarUrl: '  https://cdn.oanyeh.fr/a.png  ',
      });
      expect(trimmedRes.bio).toBe('Bonjour');
      expect(trimmedRes.city).toBe('Paris');
      expect(trimmedRes.avatarUrl).toBe('https://cdn.oanyeh.fr/a.png');
    });

    it('rejects optional texts exceeding max length (bio > 500, city > 80, avatarUrl > 512)', async () => {
      const profiles = { upsert: jest.fn() } as unknown as IUserProfileRepository;
      const consents = { findActiveByUserId: jest.fn() } as unknown as IProfileConsentRepository;
      const userReader: IProfileUserReader = { findById: jest.fn().mockResolvedValue(activeUser) };
      const useCase = new UpsertMyProfileUseCase(profiles, consents, userReader, clock);

      await expect(useCase.execute({ ...baseInput, bio: 'a'.repeat(501) })).rejects.toThrow(
        ValidationDomainError,
      );
      await expect(useCase.execute({ ...baseInput, city: 'a'.repeat(81) })).rejects.toThrow(
        ValidationDomainError,
      );
      await expect(useCase.execute({ ...baseInput, avatarUrl: 'a'.repeat(513) })).rejects.toThrow(
        ValidationDomainError,
      );
    });
  });

  describe('ListConsentsUseCase', () => {
    it('deduplicates multiple records per consentType preferring active over revoked, newer grantedAt, and newer revokedAt', async () => {
      const records: ProfileConsent[] = [
        // TERMS_OF_SERVICE: active comes first, older revoked comes second -> keep active
        createConsent({
          id: 'tos-active',
          consentType: 'TERMS_OF_SERVICE',
          policyVersion: '2026-11',
          grantedAt: new Date('2026-11-05T10:00:00.000Z'),
          revokedAt: null,
        }),
        createConsent({
          id: 'tos-revoked',
          consentType: 'TERMS_OF_SERVICE',
          policyVersion: '2026-10',
          grantedAt: new Date('2026-11-01T10:00:00.000Z'),
          revokedAt: new Date('2026-11-04T10:00:00.000Z'),
        }),
        // PRIVACY_POLICY: revoked first, active second -> replace with active
        createConsent({
          id: 'pp-revoked',
          consentType: 'PRIVACY_POLICY',
          policyVersion: '2026-10',
          grantedAt: new Date('2026-11-01T10:00:00.000Z'),
          revokedAt: new Date('2026-11-02T10:00:00.000Z'),
        }),
        createConsent({
          id: 'pp-active',
          consentType: 'PRIVACY_POLICY',
          policyVersion: '2026-11',
          grantedAt: new Date('2026-11-03T10:00:00.000Z'),
          revokedAt: null,
        }),
        // SENSITIVE_DATA_FAITH_AND_VALUES: two revoked with different grantedAt -> pick newer grantedAt
        createConsent({
          id: 'faith-old',
          consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
          policyVersion: '2026-10',
          grantedAt: new Date('2026-11-01T10:00:00.000Z'),
          revokedAt: new Date('2026-11-02T10:00:00.000Z'),
        }),
        createConsent({
          id: 'faith-new',
          consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
          policyVersion: '2026-11',
          grantedAt: new Date('2026-11-06T10:00:00.000Z'),
          revokedAt: new Date('2026-11-07T10:00:00.000Z'),
        }),
        // AI_SUMMARY_PROCESSING: two revoked with same grantedAt -> pick newer revokedAt
        createConsent({
          id: 'ai-1',
          consentType: 'AI_SUMMARY_PROCESSING',
          policyVersion: '2026-10',
          grantedAt: new Date('2026-11-01T10:00:00.000Z'),
          revokedAt: new Date('2026-11-02T10:00:00.000Z'),
        }),
        createConsent({
          id: 'ai-2',
          consentType: 'AI_SUMMARY_PROCESSING',
          policyVersion: '2026-11',
          grantedAt: new Date('2026-11-01T10:00:00.000Z'),
          revokedAt: new Date('2026-11-08T10:00:00.000Z'),
        }),
      ];

      const consents = {
        findAllByUserId: jest.fn().mockResolvedValue(records),
      } as unknown as IProfileConsentRepository;

      const useCase = new ListConsentsUseCase(consents);
      const result = await useCase.execute({ userId: USER_ID });

      expect(result.items).toHaveLength(4);
      expect(result.items[0]).toMatchObject({
        consentType: 'TERMS_OF_SERVICE',
        policyVersion: '2026-11',
        granted: true,
        revokedAt: null,
      });
      expect(result.items[1]).toMatchObject({
        consentType: 'PRIVACY_POLICY',
        policyVersion: '2026-11',
        granted: true,
        revokedAt: null,
      });
      expect(result.items[2]).toMatchObject({
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        granted: false,
        revokedAt: '2026-11-07T10:00:00.000Z',
      });
      expect(result.items[3]).toMatchObject({
        consentType: 'AI_SUMMARY_PROCESSING',
        policyVersion: '2026-11',
        granted: false,
        revokedAt: '2026-11-08T10:00:00.000Z',
      });
    });
  });

  describe('RecordConsentUseCase', () => {
    function buildMocks(initialConsents: ProfileConsent[] = []) {
      const store = [...initialConsents];
      let profile: UserProfile | null = createProfile({
        faithPreference: 'WITH_FAITH',
        isDiscoverable: true,
      });

      const consentsRepo: IProfileConsentRepository = {
        findAllByUserId: jest.fn(async () => store),
        findActiveByUserId: jest.fn(async () => store.filter((c) => c.isActive)),
        findByUserIdAndType: jest.fn(async (_uid, type) =>
          store
            .filter((c) => c.consentType === type)
            .sort((a, b) => b.grantedAt.getTime() - a.grantedAt.getTime()),
        ),
        revokeActiveByType: jest.fn(async (_uid, type, revokedAt) => {
          let count = 0;
          for (let i = 0; i < store.length; i += 1) {
            if (store[i].consentType === type && store[i].isActive) {
              store[i] = createConsent({
                id: store[i].id,
                consentType: store[i].consentType,
                policyVersion: store[i].policyVersion,
                grantedAt: store[i].grantedAt,
                revokedAt,
              });
              count += 1;
            }
          }
          return count;
        }),
        create: jest.fn(async (input) => {
          const created = ProfileConsent.create(input);
          store.push(created);
          return created;
        }),
      };

      const profilesRepo: IUserProfileRepository = {
        findByUserId: jest.fn(async () => profile),
        upsert: jest.fn(),
        resetFaithPreferenceToWithoutFaith: jest.fn(async () => {
          if (profile) {
            profile = createProfile({
              faithPreference: 'WITHOUT_FAITH',
              isDiscoverable: profile.isDiscoverable,
            });
          }
        }),
        disableDiscoverable: jest.fn(async () => {
          if (profile) {
            profile = createProfile({
              faithPreference: profile.faithPreference,
              isDiscoverable: false,
            });
          }
        }),
      };

      const unitOfWork: IProfilesUnitOfWork = {
        runInTransaction: async (work) => work({ profiles: profilesRepo, consents: consentsRepo }),
      };

      const userReader: IProfileUserReader = {
        findById: jest.fn().mockResolvedValue(activeUser),
      };

      return {
        store,
        getProfile: () => profile,
        consentsRepo,
        profilesRepo,
        unitOfWork,
        userReader,
      };
    }

    it('rejects blank or oversized policyVersion and unknown user', async () => {
      const { unitOfWork, userReader } = buildMocks();
      const useCase = new RecordConsentUseCase(userReader, unitOfWork, clock, idGenerator);

      await expect(
        useCase.execute({
          userId: USER_ID,
          consentType: 'AI_SUMMARY_PROCESSING',
          policyVersion: '   ',
          granted: true,
        }),
      ).rejects.toThrow(ValidationDomainError);

      await expect(
        useCase.execute({
          userId: USER_ID,
          consentType: 'AI_SUMMARY_PROCESSING',
          policyVersion: 'v'.repeat(33),
          granted: true,
        }),
      ).rejects.toThrow(ValidationDomainError);

      (userReader.findById as jest.Mock).mockResolvedValueOnce(null);
      await expect(
        useCase.execute({
          userId: USER_ID,
          consentType: 'AI_SUMMARY_PROCESSING',
          policyVersion: '2026-11',
          granted: true,
        }),
      ).rejects.toThrow(ProfileUserNotFoundError);
    });

    it('creates a revoked record when revoking a consent with no prior history', async () => {
      const { store, getProfile, profilesRepo, unitOfWork, userReader } = buildMocks();
      const useCase = new RecordConsentUseCase(userReader, unitOfWork, clock, idGenerator);

      const res = await useCase.execute({
        userId: USER_ID,
        consentType: 'AI_SUMMARY_PROCESSING',
        policyVersion: '2026-11',
        granted: false,
      });

      expect(res.granted).toBe(false);
      expect(res.revokedAt).toBe(fixedNow.toISOString());
      expect(store).toHaveLength(1);
      expect(profilesRepo.resetFaithPreferenceToWithoutFaith).not.toHaveBeenCalled();
      expect(profilesRepo.disableDiscoverable).not.toHaveBeenCalled();
      expect(getProfile()?.isDiscoverable).toBe(true);
    });

    it('returns existing already-revoked record when revoking again without active consent', async () => {
      const alreadyRevoked = createConsent({
        id: 'c-old',
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-10',
        grantedAt: new Date('2026-10-01T00:00:00.000Z'),
        revokedAt: new Date('2026-10-15T00:00:00.000Z'),
      });
      const { store, profilesRepo, unitOfWork, userReader } = buildMocks([alreadyRevoked]);
      const useCase = new RecordConsentUseCase(userReader, unitOfWork, clock, idGenerator);

      const res = await useCase.execute({
        userId: USER_ID,
        consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
        policyVersion: '2026-11',
        granted: false,
      });

      expect(res.granted).toBe(false);
      expect(res.policyVersion).toBe('2026-10');
      expect(res.revokedAt).toBe('2026-10-15T00:00:00.000Z');
      expect(store).toHaveLength(1);
      expect(profilesRepo.resetFaithPreferenceToWithoutFaith).toHaveBeenCalledWith(USER_ID);
    });
  });
});
