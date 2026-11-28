import { RefreshSessionUseCase } from '../../src/modules/auth/application/use-cases/refresh-session.use-case';
import { RefreshSession } from '../../src/modules/auth/domain/entities/refresh-session.entity';
import { UserAccount } from '../../src/modules/auth/domain/entities/user-account.entity';
import {
  InvalidRefreshTokenError,
  RefreshTokenExpiredError,
  RefreshTokenReusedError,
} from '../../src/modules/auth/domain/errors/auth.errors';
import {
  AuthTransactionContext,
  IAuthUnitOfWork,
} from '../../src/modules/auth/domain/ports/auth-unit-of-work.port';
import { IRefreshSessionRepository } from '../../src/modules/auth/domain/ports/refresh-session.repository.port';
import { ITokenServicePort } from '../../src/modules/auth/domain/ports/token-service.port';
import { IUserAccountRepository } from '../../src/modules/auth/domain/ports/user-account.repository.port';
import { IUserConsentRepository } from '../../src/modules/auth/domain/ports/user-consent.repository.port';
import { IVerificationCodeRepository } from '../../src/modules/auth/domain/ports/verification-code.repository.port';
import { BirthDate } from '../../src/modules/auth/domain/value-objects/birth-date.vo';
import { Email } from '../../src/modules/auth/domain/value-objects/email.vo';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';

describe('RefreshSessionUseCase (Strict Rotation & Reuse Detection)', () => {
  const now = new Date('2026-11-28T10:00:00.000Z');
  const activeUser = UserAccount.create({
    id: 'user-1',
    email: Email.create('sarah@exemple.fr'),
    phoneE164: null,
    passwordHash: 'hash',
    birthDate: BirthDate.fromIsoDateString('1997-05-14'),
    role: 'USER',
    status: 'ACTIVE',
    emailVerifiedAt: now,
    phoneVerifiedAt: null,
    hasCompletedProfile: false,
    createdAt: now,
    updatedAt: now,
  });

  let userRepo: jest.Mocked<IUserAccountRepository>;
  let refreshRepo: jest.Mocked<IRefreshSessionRepository>;
  let tokenService: jest.Mocked<ITokenServicePort>;
  let unitOfWork: IAuthUnitOfWork;
  let useCase: RefreshSessionUseCase;

  beforeEach(() => {
    userRepo = {
      findByEmail: jest.fn(),
      findByPhoneE164: jest.fn(),
      findById: jest.fn().mockResolvedValue(activeUser),
      create: jest.fn(),
      markEmailVerifiedAndActive: jest.fn(),
    };
    refreshRepo = {
      findByTokenHash: jest.fn(),
      create: jest.fn().mockImplementation(async (input) =>
        RefreshSession.create({
          ...input,
          revokedAt: null,
          replacedById: null,
        }),
      ),
      markReplacedIfActive: jest.fn().mockResolvedValue(true),
      revokeFamily: jest.fn().mockResolvedValue(undefined),
      revokeAllForUser: jest.fn().mockResolvedValue(undefined),
    };
    tokenService = {
      signAccessToken: jest.fn().mockResolvedValue('new-access-token'),
      signRefreshToken: jest.fn().mockResolvedValue('new-refresh-token'),
      verifyRefreshToken: jest.fn().mockResolvedValue({
        valid: true,
        claims: { sub: 'user-1', jti: 'session-1', familyId: 'family-1' },
      }),
      hashRefreshToken: jest.fn((t) => `hash(${t})`),
      getAccessTtlSeconds: jest.fn().mockReturnValue(900),
      getRefreshTtlSeconds: jest.fn().mockReturnValue(2592000),
    };
    unitOfWork = {
      runInTransaction: async <T>(work: (ctx: AuthTransactionContext) => Promise<T>): Promise<T> =>
        work({
          users: userRepo,
          refreshSessions: refreshRepo,
          verificationCodes: {} as IVerificationCodeRepository,
          consents: {} as IUserConsentRepository,
        }),
    };
    const clock: IClock = {
      now: () => now,
      todayUtcDateString: () => '2026-11-28',
    };
    const idGenerator: IIdGenerator = {
      nextUuid: () => 'session-2',
    };

    useCase = new RefreshSessionUseCase(
      userRepo,
      refreshRepo,
      unitOfWork,
      tokenService,
      clock,
      idGenerator,
    );
  });

  it('rotates an active refresh token within the same tokenFamilyId', async () => {
    refreshRepo.findByTokenHash.mockResolvedValueOnce(
      RefreshSession.create({
        id: 'session-1',
        userId: 'user-1',
        tokenFamilyId: 'family-1',
        tokenHash: 'hash(old-refresh-token)',
        expiresAt: new Date('2026-12-28T10:00:00.000Z'),
        revokedAt: null,
        replacedById: null,
        createdAt: new Date('2026-11-28T09:00:00.000Z'),
      }),
    );

    const result = await useCase.execute({ refreshToken: 'old-refresh-token' });

    expect(result.accessToken).toBe('new-access-token');
    expect(result.refreshToken).toBe('new-refresh-token');
    expect(result.expiresInSeconds).toBe(900);
    expect(refreshRepo.markReplacedIfActive).toHaveBeenCalledWith('session-1', 'session-2', now);
    expect(refreshRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'session-2',
        userId: 'user-1',
        tokenFamilyId: 'family-1',
        tokenHash: 'hash(new-refresh-token)',
      }),
    );
  });

  it('revokes the entire tokenFamilyId and throws REFRESH_TOKEN_REUSED when an already replaced token is reused', async () => {
    refreshRepo.findByTokenHash.mockResolvedValueOnce(
      RefreshSession.create({
        id: 'session-1',
        userId: 'user-1',
        tokenFamilyId: 'family-1',
        tokenHash: 'hash(reused-token)',
        expiresAt: new Date('2026-12-28T10:00:00.000Z'),
        revokedAt: new Date('2026-11-28T09:30:00.000Z'),
        replacedById: 'session-2',
        createdAt: new Date('2026-11-28T09:00:00.000Z'),
      }),
    );

    await expect(useCase.execute({ refreshToken: 'reused-token' })).rejects.toThrow(
      RefreshTokenReusedError,
    );

    expect(refreshRepo.revokeFamily).toHaveBeenCalledWith('family-1', now);
    expect(refreshRepo.create).not.toHaveBeenCalled();
  });

  it('revokes the entire family if a concurrent request already consumed the token', async () => {
    refreshRepo.findByTokenHash.mockResolvedValueOnce(
      RefreshSession.create({
        id: 'session-1',
        userId: 'user-1',
        tokenFamilyId: 'family-1',
        tokenHash: 'hash(race-token)',
        expiresAt: new Date('2026-12-28T10:00:00.000Z'),
        revokedAt: null,
        replacedById: null,
        createdAt: new Date('2026-11-28T09:00:00.000Z'),
      }),
    );
    refreshRepo.markReplacedIfActive.mockResolvedValueOnce(false);

    await expect(useCase.execute({ refreshToken: 'race-token' })).rejects.toThrow(
      RefreshTokenReusedError,
    );

    expect(refreshRepo.revokeFamily).toHaveBeenCalledWith('family-1', now);
    expect(refreshRepo.create).not.toHaveBeenCalled();
  });

  it('throws TOKEN_EXPIRED when token verification reports expired', async () => {
    tokenService.verifyRefreshToken.mockResolvedValueOnce({ valid: false, reason: 'EXPIRED' });

    await expect(useCase.execute({ refreshToken: 'expired-token' })).rejects.toThrow(
      RefreshTokenExpiredError,
    );
  });

  it('throws UNAUTHORIZED when token is invalid', async () => {
    tokenService.verifyRefreshToken.mockResolvedValueOnce({ valid: false, reason: 'INVALID' });

    await expect(useCase.execute({ refreshToken: 'bad-token' })).rejects.toThrow(
      InvalidRefreshTokenError,
    );
  });
});
