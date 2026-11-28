import { IClock } from '../../src/shared/domain/ports/clock.port';
import { ExportMyDataUseCase } from '../../src/modules/safety/application/use-cases/export-my-data.use-case';
import {
  AccountNotFoundForSafetyError,
  AccountSuspendedForSafetyError,
} from '../../src/modules/safety/domain/errors/safety.errors';
import { ISafetyDataExportRepository } from '../../src/modules/safety/domain/ports/safety-data-export.repository.port';

describe('ExportMyDataUseCase (Unit)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const now = new Date('2026-11-28T12:00:00.000Z');

  let exportRepo: jest.Mocked<ISafetyDataExportRepository>;
  let clock: IClock;
  let useCase: ExportMyDataUseCase;

  beforeEach(() => {
    exportRepo = {
      findUserExportBundle: jest.fn(),
    };
    clock = {
      now: () => now,
      todayUtcDateString: () => '2026-11-28',
    };
    useCase = new ExportMyDataUseCase(exportRepo, clock);
  });

  it('throws AccountNotFoundForSafetyError when user bundle is missing', async () => {
    exportRepo.findUserExportBundle.mockResolvedValue(null);

    await expect(useCase.execute({ userId })).rejects.toThrow(AccountNotFoundForSafetyError);
  });

  it('throws AccountSuspendedForSafetyError when account status is DELETED', async () => {
    exportRepo.findUserExportBundle.mockResolvedValue({
      account: {
        id: userId,
        email: `deleted-${userId}@deleted.oanyeh.local`,
        passwordHash: '!DELETED_ACCOUNT!',
        birthDate: new Date('1900-01-01T00:00:00.000Z'),
        role: 'USER',
        status: 'DELETED',
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        createdAt: now,
        hasCompletedProfile: false,
      },
      profile: null,
      consents: [],
      ownAnswers: [],
      ownMessages: [],
    });

    await expect(useCase.execute({ userId })).rejects.toThrow(AccountSuspendedForSafetyError);
  });

  it('returns mapped export DTO when user is active', async () => {
    exportRepo.findUserExportBundle.mockResolvedValue({
      account: {
        id: userId,
        email: 'sarah@exemple.fr',
        passwordHash: '$scrypt$N=16384,r=8,p=1$aa$bb',
        birthDate: new Date('1996-05-15T00:00:00.000Z'),
        role: 'USER',
        status: 'ACTIVE',
        emailVerifiedAt: now,
        phoneVerifiedAt: null,
        createdAt: now,
        hasCompletedProfile: false,
      },
      profile: null,
      consents: [],
      ownAnswers: [],
      ownMessages: [],
    });

    const result = await useCase.execute({ userId });

    expect(result).toEqual({
      exportedAt: now.toISOString(),
      account: {
        id: userId,
        email: 'sarah@exemple.fr',
        role: 'USER',
        status: 'ACTIVE',
        emailVerified: true,
        phoneVerified: false,
        hasCompletedProfile: false,
        createdAt: now.toISOString(),
      },
      profile: null,
      consents: [],
      ownAnswers: [],
      ownMessages: [],
    });
  });
});
