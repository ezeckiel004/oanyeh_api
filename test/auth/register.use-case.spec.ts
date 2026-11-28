import { RegisterUseCase } from '../../src/modules/auth/application/use-cases/register.use-case';
import {
  EmailAlreadyExistsError,
  PhoneAlreadyExistsError,
  UnderageNotAllowedError,
} from '../../src/modules/auth/domain/errors/auth.errors';
import { UserAccount } from '../../src/modules/auth/domain/entities/user-account.entity';
import {
  AuthTransactionContext,
  IAuthUnitOfWork,
} from '../../src/modules/auth/domain/ports/auth-unit-of-work.port';
import { IOtpCodeGeneratorPort } from '../../src/modules/auth/domain/ports/otp-code-generator.port';
import { IOtpEmailSenderPort } from '../../src/modules/auth/domain/ports/otp-email-sender.port';
import { IPasswordHasherPort } from '../../src/modules/auth/domain/ports/password-hasher.port';
import { IRefreshSessionRepository } from '../../src/modules/auth/domain/ports/refresh-session.repository.port';
import { IUserAccountRepository } from '../../src/modules/auth/domain/ports/user-account.repository.port';
import { IUserConsentRepository } from '../../src/modules/auth/domain/ports/user-consent.repository.port';
import { IVerificationCodeRepository } from '../../src/modules/auth/domain/ports/verification-code.repository.port';
import { BirthDate } from '../../src/modules/auth/domain/value-objects/birth-date.vo';
import { Email } from '../../src/modules/auth/domain/value-objects/email.vo';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';

describe('RegisterUseCase', () => {
  const now = new Date('2026-11-28T10:00:00.000Z');
  let uuidCounter: number;
  let userRepo: jest.Mocked<IUserAccountRepository>;
  let consentRepo: jest.Mocked<IUserConsentRepository>;
  let verificationRepo: jest.Mocked<IVerificationCodeRepository>;
  let refreshRepo: jest.Mocked<IRefreshSessionRepository>;
  let unitOfWork: IAuthUnitOfWork;
  let passwordHasher: jest.Mocked<IPasswordHasherPort>;
  let otpGenerator: jest.Mocked<IOtpCodeGeneratorPort>;
  let otpSender: jest.Mocked<IOtpEmailSenderPort>;
  let clock: IClock;
  let idGenerator: IIdGenerator;
  let useCase: RegisterUseCase;

  beforeEach(() => {
    uuidCounter = 0;
    userRepo = {
      findByEmail: jest.fn().mockResolvedValue(null),
      findByPhoneE164: jest.fn().mockResolvedValue(null),
      findById: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async (input) =>
        UserAccount.create({
          id: input.id,
          email: Email.create(input.email),
          phoneE164: null,
          passwordHash: input.passwordHash,
          birthDate: BirthDate.fromDate(input.birthDate),
          role: 'USER',
          status: 'PENDING_VERIFICATION',
          emailVerifiedAt: null,
          phoneVerifiedAt: null,
          hasCompletedProfile: false,
          createdAt: input.createdAt,
          updatedAt: input.createdAt,
        }),
      ),
      markEmailVerifiedAndActive: jest.fn(),
    };
    consentRepo = {
      createMany: jest.fn().mockResolvedValue([]),
    };
    verificationRepo = {
      findLatestActive: jest.fn(),
      countRecentSince: jest.fn(),
      create: jest.fn().mockResolvedValue({}),
      incrementAttempts: jest.fn(),
      markConsumed: jest.fn(),
      consumeAllActive: jest.fn(),
    };
    refreshRepo = {
      findByTokenHash: jest.fn(),
      create: jest.fn(),
      markReplacedIfActive: jest.fn(),
      revokeFamily: jest.fn(),
      revokeAllForUser: jest.fn(),
    };
    unitOfWork = {
      runInTransaction: async <T>(work: (ctx: AuthTransactionContext) => Promise<T>): Promise<T> =>
        work({
          users: userRepo,
          consents: consentRepo,
          verificationCodes: verificationRepo,
          refreshSessions: refreshRepo,
        }),
    };
    passwordHasher = {
      hash: jest.fn().mockResolvedValue('hashed-password'),
      verify: jest.fn(),
    };
    otpGenerator = {
      generateSixDigitCode: jest.fn().mockReturnValue('482910'),
      hashCode: jest.fn().mockReturnValue('hashed-otp'),
      verifyCode: jest.fn(),
    };
    otpSender = {
      sendOtpEmail: jest.fn().mockResolvedValue(undefined),
    };
    clock = {
      now: () => now,
      todayUtcDateString: () => '2026-11-28',
    };
    idGenerator = {
      nextUuid: () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, '0')}`,
    };

    useCase = new RegisterUseCase(
      userRepo,
      unitOfWork,
      passwordHasher,
      otpGenerator,
      otpSender,
      clock,
      idGenerator,
    );
  });

  it('registers an adult user, records 3 initial consents, hashes OTP and sends email', async () => {
    const result = await useCase.execute({
      email: '  Sarah@Exemple.FR ',
      phoneE164: '+33612345678',
      password: 'MotDePasseTresSur2026!',
      birthDate: '2008-11-28',
      acceptedTermsVersion: '2026-11',
      acceptedPrivacyVersion: '2026-11',
    });

    expect(result).toEqual({
      userId: '00000000-0000-4000-8000-000000000001',
      status: 'PENDING_VERIFICATION',
      verificationChannel: 'EMAIL',
      verificationExpiresAt: '2026-11-28T10:15:00.000Z',
    });

    expect(userRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'sarah@exemple.fr',
        phoneE164: '+33612345678',
        passwordHash: 'hashed-password',
      }),
    );

    expect(consentRepo.createMany).toHaveBeenCalledWith([
      expect.objectContaining({
        consentType: 'TERMS_OF_SERVICE',
        policyVersion: '2026-11',
      }),
      expect.objectContaining({
        consentType: 'PRIVACY_POLICY',
        policyVersion: '2026-11',
      }),
      expect.objectContaining({
        consentType: 'AGE_DECLARATION_18_PLUS',
        policyVersion: '2026-11',
      }),
    ]);

    expect(verificationRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: 'EMAIL',
        target: 'sarah@exemple.fr',
        codeHash: 'hashed-otp',
        expiresAt: new Date('2026-11-28T10:15:00.000Z'),
      }),
    );

    expect(otpSender.sendOtpEmail).toHaveBeenCalledWith({
      toEmail: 'sarah@exemple.fr',
      code: '482910',
      expiresInMinutes: 15,
    });
  });

  it('rejects underage user (< 18 UTC) with UnderageNotAllowedError and persists nothing', async () => {
    await expect(
      useCase.execute({
        email: 'carol@exemple.fr',
        password: 'MotDePasseTresSur2026!',
        birthDate: '2008-11-29',
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      }),
    ).rejects.toThrow(UnderageNotAllowedError);

    expect(userRepo.create).not.toHaveBeenCalled();
    expect(consentRepo.createMany).not.toHaveBeenCalled();
    expect(otpSender.sendOtpEmail).not.toHaveBeenCalled();
  });

  it('rejects duplicate email with EmailAlreadyExistsError (409)', async () => {
    userRepo.findByEmail.mockResolvedValueOnce(
      UserAccount.create({
        id: 'existing-user',
        email: Email.create('sarah@exemple.fr'),
        phoneE164: null,
        passwordHash: 'hash',
        birthDate: BirthDate.fromIsoDateString('1995-01-01'),
        role: 'USER',
        status: 'ACTIVE',
        emailVerifiedAt: now,
        phoneVerifiedAt: null,
        hasCompletedProfile: false,
        createdAt: now,
        updatedAt: now,
      }),
    );

    await expect(
      useCase.execute({
        email: 'sarah@exemple.fr',
        password: 'MotDePasseTresSur2026!',
        birthDate: '1997-05-14',
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      }),
    ).rejects.toThrow(EmailAlreadyExistsError);
  });

  it('rejects duplicate phone number with PhoneAlreadyExistsError (409)', async () => {
    userRepo.findByPhoneE164.mockResolvedValueOnce(
      UserAccount.create({
        id: 'existing-user',
        email: Email.create('other@exemple.fr'),
        phoneE164: null,
        passwordHash: 'hash',
        birthDate: BirthDate.fromIsoDateString('1995-01-01'),
        role: 'USER',
        status: 'ACTIVE',
        emailVerifiedAt: now,
        phoneVerifiedAt: null,
        hasCompletedProfile: false,
        createdAt: now,
        updatedAt: now,
      }),
    );

    await expect(
      useCase.execute({
        email: 'sarah@exemple.fr',
        phoneE164: '+33612345678',
        password: 'MotDePasseTresSur2026!',
        birthDate: '1997-05-14',
        acceptedTermsVersion: '2026-11',
        acceptedPrivacyVersion: '2026-11',
      }),
    ).rejects.toThrow(PhoneAlreadyExistsError);
  });
});
