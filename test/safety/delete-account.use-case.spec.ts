import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { AccountDeletedEvent } from '../../src/shared/events/account.events';
import { DeleteAccountUseCase } from '../../src/modules/safety/application/use-cases/delete-account.use-case';
import {
  AccountDeletedOrUnavailableError,
  InvalidCurrentPasswordError,
  InvalidDeleteConfirmationError,
} from '../../src/modules/safety/domain/errors/safety.errors';
import { IPasswordVerifierPort } from '../../src/modules/safety/domain/ports/password-verifier.port';
import { ISafetyAccountRepository } from '../../src/modules/safety/domain/ports/safety-account.repository.port';
import { ISafetyReportRepository } from '../../src/modules/safety/domain/ports/safety-report.repository.port';
import { ISafetyUnitOfWork } from '../../src/modules/safety/domain/ports/safety-unit-of-work.port';

describe('DeleteAccountUseCase (Unit)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const now = new Date('2026-11-28T12:00:00.000Z');

  let accountRepo: jest.Mocked<ISafetyAccountRepository>;
  let unitOfWork: ISafetyUnitOfWork;
  let passwordVerifier: jest.Mocked<IPasswordVerifierPort>;
  let eventBus: jest.Mocked<IDomainEventBus>;
  let clock: IClock;
  let useCase: DeleteAccountUseCase;

  const activeAccount = {
    id: userId,
    email: 'sarah@exemple.fr',
    passwordHash: '$scrypt$N=16384,r=8,p=1$aa$bb',
    birthDate: new Date('1996-05-15T00:00:00.000Z'),
    role: 'USER' as const,
    status: 'ACTIVE' as const,
    emailVerifiedAt: now,
    phoneVerifiedAt: null,
    createdAt: now,
    hasCompletedProfile: true,
  };

  beforeEach(() => {
    accountRepo = {
      findAccountById: jest.fn(),
      revokeAllRefreshTokens: jest.fn().mockResolvedValue(undefined),
      deleteVerificationCodes: jest.fn().mockResolvedValue(undefined),
      deleteUserConsents: jest.fn().mockResolvedValue(undefined),
      deleteDailySuggestionsForUser: jest.fn().mockResolvedValue(undefined),
      anonymizeUser: jest.fn().mockResolvedValue(undefined),
      anonymizeProfileIfExists: jest.fn().mockResolvedValue(undefined),
      closeActiveRelationsForDeletedUser: jest.fn().mockResolvedValue({
        affectedMatchIds: ['m1'],
        affectedJourneyIds: ['j1'],
        affectedConversationIds: ['c1'],
      }),
    };
    unitOfWork = {
      runInTransaction: jest.fn(async (work) =>
        work({
          reports: {} as ISafetyReportRepository,
          accounts: accountRepo,
        }),
      ),
    };
    passwordVerifier = {
      verify: jest.fn(),
    };
    eventBus = {
      publish: jest.fn().mockResolvedValue(undefined),
      publishAll: jest.fn().mockResolvedValue(undefined),
    };
    clock = {
      now: () => now,
      todayUtcDateString: () => '2026-11-28',
    };

    useCase = new DeleteAccountUseCase(accountRepo, unitOfWork, passwordVerifier, eventBus, clock);
  });

  it('rejects invalid confirmation text before hitting repository', async () => {
    await expect(
      useCase.execute({
        userId,
        currentPassword: 'Password123!',
        confirmationText: 'supprimer',
      }),
    ).rejects.toThrow(InvalidDeleteConfirmationError);

    expect(accountRepo.findAccountById).not.toHaveBeenCalled();
  });

  it('throws AccountDeletedOrUnavailableError when user is missing or already DELETED', async () => {
    accountRepo.findAccountById.mockResolvedValueOnce(null);
    await expect(
      useCase.execute({ userId, currentPassword: 'x', confirmationText: 'SUPPRIMER' }),
    ).rejects.toThrow(AccountDeletedOrUnavailableError);

    accountRepo.findAccountById.mockResolvedValueOnce({ ...activeAccount, status: 'DELETED' });
    await expect(
      useCase.execute({ userId, currentPassword: 'x', confirmationText: 'SUPPRIMER' }),
    ).rejects.toThrow(AccountDeletedOrUnavailableError);
  });

  it('throws InvalidCurrentPasswordError when password verification fails', async () => {
    accountRepo.findAccountById.mockResolvedValueOnce(activeAccount);
    passwordVerifier.verify.mockResolvedValueOnce(false);

    await expect(
      useCase.execute({ userId, currentPassword: 'wrong', confirmationText: 'SUPPRIMER' }),
    ).rejects.toThrow(InvalidCurrentPasswordError);

    expect(accountRepo.anonymizeUser).not.toHaveBeenCalled();
  });

  it('purges tokens/codes/consents/suggestions, anonymizes user & profile, closes relations, and emits AccountDeletedEvent', async () => {
    accountRepo.findAccountById.mockResolvedValueOnce(activeAccount);
    passwordVerifier.verify.mockResolvedValueOnce(true);

    await useCase.execute({
      userId,
      currentPassword: 'MotDePasseTresSur2026!',
      confirmationText: 'SUPPRIMER',
    });

    expect(accountRepo.revokeAllRefreshTokens).toHaveBeenCalledWith(userId, now);
    expect(accountRepo.deleteVerificationCodes).toHaveBeenCalledWith(userId);
    expect(accountRepo.deleteUserConsents).toHaveBeenCalledWith(userId);
    expect(accountRepo.deleteDailySuggestionsForUser).toHaveBeenCalledWith(userId);
    expect(accountRepo.anonymizeUser).toHaveBeenCalledWith(
      userId,
      expect.objectContaining({
        email: `deleted-${userId}@deleted.oanyeh.local`,
        status: 'DELETED',
      }),
    );
    expect(accountRepo.anonymizeProfileIfExists).toHaveBeenCalledWith(
      userId,
      expect.objectContaining({
        displayName: 'Compte supprimé',
        isDiscoverable: false,
      }),
    );
    expect(accountRepo.closeActiveRelationsForDeletedUser).toHaveBeenCalledWith(userId, now);

    expect(eventBus.publish).toHaveBeenCalledTimes(1);
    const published = eventBus.publish.mock.calls[0][0] as AccountDeletedEvent;
    expect(published.payload).toEqual({
      userId,
      affectedMatchIds: ['m1'],
      affectedJourneyIds: ['j1'],
      affectedConversationIds: ['c1'],
    });
  });
});
