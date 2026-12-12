import * as net from 'net';
import { ConfigService } from '@nestjs/config';
import { GetMeUseCase } from '../../src/modules/auth/application/use-cases/get-me.use-case';
import { LoginUseCase } from '../../src/modules/auth/application/use-cases/login.use-case';
import { LogoutUseCase } from '../../src/modules/auth/application/use-cases/logout.use-case';
import { ResendVerificationUseCase } from '../../src/modules/auth/application/use-cases/resend-verification.use-case';
import { VerifyContactUseCase } from '../../src/modules/auth/application/use-cases/verify-contact.use-case';
import { UserAccount } from '../../src/modules/auth/domain/entities/user-account.entity';
import { VerificationCode } from '../../src/modules/auth/domain/entities/verification-code.entity';
import {
  AccountSuspendedOrDisabledError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  InvalidVerificationCodeError,
  LoginRateLimitError,
  OtpAttemptsExceededError,
  OtpResendRateLimitError,
} from '../../src/modules/auth/domain/errors/auth.errors';
import { OtpPolicy } from '../../src/modules/auth/domain/policies/otp.policy';
import { InMemoryLoginAttemptTrackerAdapter } from '../../src/modules/auth/infrastructure/adapters/in-memory-login-attempt-tracker.adapter';
import {
  AuthTransactionContext,
  IAuthUnitOfWork,
} from '../../src/modules/auth/domain/ports/auth-unit-of-work.port';
import { IOtpCodeGeneratorPort } from '../../src/modules/auth/domain/ports/otp-code-generator.port';
import { IOtpEmailSenderPort } from '../../src/modules/auth/domain/ports/otp-email-sender.port';
import { IPasswordHasherPort } from '../../src/modules/auth/domain/ports/password-hasher.port';
import { IRefreshSessionRepository } from '../../src/modules/auth/domain/ports/refresh-session.repository.port';
import { ITokenServicePort } from '../../src/modules/auth/domain/ports/token-service.port';
import { IUserAccountRepository } from '../../src/modules/auth/domain/ports/user-account.repository.port';
import { IUserConsentRepository } from '../../src/modules/auth/domain/ports/user-consent.repository.port';
import { IVerificationCodeRepository } from '../../src/modules/auth/domain/ports/verification-code.repository.port';
import { BirthDate } from '../../src/modules/auth/domain/value-objects/birth-date.vo';
import { Email } from '../../src/modules/auth/domain/value-objects/email.vo';
import { OtpCode } from '../../src/modules/auth/domain/value-objects/otp-code.vo';
import { PhoneNumber } from '../../src/modules/auth/domain/value-objects/phone-number.vo';
import { SmtpOtpEmailSenderAdapter } from '../../src/modules/auth/infrastructure/adapters/smtp-otp-email-sender.adapter';
import { EnvConfig } from '../../src/shared/config/env.schema';
import {
  UnauthorizedDomainError,
  ValidationDomainError,
} from '../../src/shared/domain/domain-error';
import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { PiiRedactingLogger } from '../../src/shared/infrastructure/logging/pii-redacting.logger';

describe('Auth Edge Cases & Branch Coverage', () => {
  const now = new Date('2026-11-28T10:00:00.000Z');
  const clock: IClock = { now: () => now, todayUtcDateString: () => '2026-11-28' };
  const idGenerator: IIdGenerator = { nextUuid: () => 'uuid-1' };

  function makeUser(
    status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED',
  ): UserAccount {
    return UserAccount.create({
      id: 'user-1',
      email: Email.create('sarah@exemple.fr'),
      phoneE164: PhoneNumber.create('+33612345678'),
      passwordHash: 'hash',
      birthDate: BirthDate.fromIsoDateString('1997-05-14'),
      role: 'USER',
      status,
      emailVerifiedAt: status === 'ACTIVE' ? now : null,
      phoneVerifiedAt: null,
      hasCompletedProfile: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  it('validates Email, PhoneNumber, OtpCode VOs', () => {
    expect(() => Email.create('invalid-email')).toThrow(ValidationDomainError);
    expect(() => Email.create('')).toThrow(ValidationDomainError);
    expect(() => PhoneNumber.create('0612345678')).toThrow(ValidationDomainError);
    expect(() => OtpCode.create('12345')).toThrow(ValidationDomainError);
    expect(() => OtpCode.create('abcdef')).toThrow(ValidationDomainError);
    expect(OtpCode.create(' 123456 ').value).toBe('123456');
  });

  it('handles GetMeUseCase missing or suspended user', async () => {
    const userRepo = {
      findById: jest.fn(),
    } as unknown as jest.Mocked<IUserAccountRepository>;
    const getMe = new GetMeUseCase(userRepo);

    userRepo.findById.mockResolvedValueOnce(null);
    await expect(getMe.execute({ userId: 'missing' })).rejects.toThrow(UnauthorizedDomainError);

    userRepo.findById.mockResolvedValueOnce(makeUser('SUSPENDED'));
    await expect(getMe.execute({ userId: 'user-1' })).rejects.toThrow(
      AccountSuspendedOrDisabledError,
    );
  });

  it('handles LoginUseCase unknown user and suspended user', async () => {
    const userRepo = {
      findByEmail: jest.fn(),
    } as unknown as jest.Mocked<IUserAccountRepository>;
    const refreshRepo = { create: jest.fn() } as unknown as jest.Mocked<IRefreshSessionRepository>;
    const hasher = { verify: jest.fn() } as unknown as jest.Mocked<IPasswordHasherPort>;
    const tokenService = {} as ITokenServicePort;

    const login = new LoginUseCase(userRepo, refreshRepo, hasher, tokenService, clock, idGenerator);

    userRepo.findByEmail.mockResolvedValueOnce(null);
    await expect(login.execute({ email: 'none@exemple.fr', password: 'pw' })).rejects.toThrow(
      InvalidCredentialsError,
    );

    userRepo.findByEmail.mockResolvedValueOnce(makeUser('PENDING_VERIFICATION'));
    hasher.verify.mockResolvedValueOnce(true);
    await expect(login.execute({ email: 'sarah@exemple.fr', password: 'pw' })).rejects.toThrow(
      EmailNotVerifiedError,
    );

    userRepo.findByEmail.mockResolvedValueOnce(makeUser('BANNED'));
    hasher.verify.mockResolvedValueOnce(true);
    await expect(login.execute({ email: 'sarah@exemple.fr', password: 'pw' })).rejects.toThrow(
      AccountSuspendedOrDisabledError,
    );
  });

  it('handles VerifyContactUseCase expired/missing/disabled/max-attempts cases', async () => {
    const userRepo = { findByEmail: jest.fn() } as unknown as jest.Mocked<IUserAccountRepository>;
    const verifRepo = {
      findLatestActive: jest.fn(),
      incrementAttempts: jest.fn(),
    } as unknown as jest.Mocked<IVerificationCodeRepository>;
    const uow = {} as IAuthUnitOfWork;
    const otpGen = { verifyCode: jest.fn() } as unknown as jest.Mocked<IOtpCodeGeneratorPort>;
    const tokenService = {} as ITokenServicePort;
    const eventBus = { publish: jest.fn() } as unknown as jest.Mocked<IDomainEventBus>;

    const verify = new VerifyContactUseCase(
      userRepo,
      verifRepo,
      uow,
      otpGen,
      tokenService,
      eventBus,
      clock,
      idGenerator,
    );

    await expect(
      verify.execute({ email: 'sarah@exemple.fr', channel: 'PHONE' as 'EMAIL', code: '123456' }),
    ).rejects.toThrow(ValidationDomainError);

    userRepo.findByEmail.mockResolvedValueOnce(makeUser('DELETED'));
    await expect(
      verify.execute({ email: 'sarah@exemple.fr', channel: 'EMAIL', code: '123456' }),
    ).rejects.toThrow(InvalidVerificationCodeError);

    userRepo.findByEmail.mockResolvedValueOnce(makeUser('PENDING_VERIFICATION'));
    verifRepo.findLatestActive.mockResolvedValueOnce(
      VerificationCode.create({
        id: 'v-1',
        userId: 'user-1',
        channel: 'EMAIL',
        target: 'sarah@exemple.fr',
        codeHash: 'hash',
        attempts: 0,
        expiresAt: new Date(now.getTime() - 1000),
        consumedAt: null,
        createdAt: now,
      }),
    );
    await expect(
      verify.execute({ email: 'sarah@exemple.fr', channel: 'EMAIL', code: '123456' }),
    ).rejects.toThrow(InvalidVerificationCodeError);

    userRepo.findByEmail.mockResolvedValueOnce(makeUser('PENDING_VERIFICATION'));
    verifRepo.findLatestActive.mockResolvedValueOnce(
      VerificationCode.create({
        id: 'v-2',
        userId: 'user-1',
        channel: 'EMAIL',
        target: 'sarah@exemple.fr',
        codeHash: 'hash',
        attempts: 5,
        expiresAt: new Date(now.getTime() + 60_000),
        consumedAt: null,
        createdAt: now,
      }),
    );
    await expect(
      verify.execute({ email: 'sarah@exemple.fr', channel: 'EMAIL', code: '123456' }),
    ).rejects.toThrow(OtpAttemptsExceededError);
  });

  it('handles ResendVerificationUseCase rate limiting and LogoutUseCase ownership check', async () => {
    const userRepo = { findByEmail: jest.fn() } as unknown as jest.Mocked<IUserAccountRepository>;
    const verifRepo = {
      countRecentSince: jest.fn(),
      consumeAllActive: jest.fn(),
      create: jest.fn(),
    } as unknown as jest.Mocked<IVerificationCodeRepository>;
    const uow: IAuthUnitOfWork = {
      runInTransaction: async <T>(work: (ctx: AuthTransactionContext) => Promise<T>): Promise<T> =>
        work({
          users: userRepo,
          verificationCodes: verifRepo,
          refreshSessions: {} as IRefreshSessionRepository,
          consents: {} as IUserConsentRepository,
        }),
    };
    const otpGen = {} as IOtpCodeGeneratorPort;
    const otpSender = {} as IOtpEmailSenderPort;

    const resend = new ResendVerificationUseCase(
      userRepo,
      verifRepo,
      uow,
      otpGen,
      otpSender,
      clock,
      idGenerator,
    );

    await expect(
      resend.execute({ email: 'sarah@exemple.fr', channel: 'PHONE' as 'EMAIL' }),
    ).rejects.toThrow(ValidationDomainError);

    userRepo.findByEmail.mockResolvedValueOnce(makeUser('PENDING_VERIFICATION'));
    verifRepo.countRecentSince.mockResolvedValueOnce(OtpPolicy.MAX_RESENDS_IN_WINDOW);
    await expect(resend.execute({ email: 'sarah@exemple.fr', channel: 'EMAIL' })).rejects.toThrow(
      OtpResendRateLimitError,
    );

    // 60s cooldown rejects quick consecutive resend even under window limit
    userRepo.findByEmail.mockResolvedValueOnce(makeUser('PENDING_VERIFICATION'));
    verifRepo.countRecentSince.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    await expect(resend.execute({ email: 'sarah@exemple.fr', channel: 'EMAIL' })).rejects.toThrow(
      OtpResendRateLimitError,
    );

    // Progressive login lockout locks after 5 consecutive failures and resets on success
    let currentTime = new Date(now.getTime());
    const mutableClock: IClock = {
      now: () => new Date(currentTime.getTime()),
      todayUtcDateString: () => '2026-11-28',
    };
    const tracker = new InMemoryLoginAttemptTrackerAdapter();
    const loginUserRepo = { findByEmail: jest.fn().mockResolvedValue(makeUser('ACTIVE')) } as unknown as jest.Mocked<IUserAccountRepository>;
    const loginRefreshRepo = { create: jest.fn() } as unknown as jest.Mocked<IRefreshSessionRepository>;
    const loginHasher = { verify: jest.fn().mockResolvedValue(false) } as unknown as jest.Mocked<IPasswordHasherPort>;
    const loginTokens = {
      signAccessToken: jest.fn().mockResolvedValue('acc'),
      signRefreshToken: jest.fn().mockResolvedValue('ref'),
      hashRefreshToken: jest.fn().mockReturnValue('rh'),
      generateRefreshToken: jest.fn().mockReturnValue({ plain: 'ref', hash: 'h' }),
      getAccessTtlSeconds: jest.fn().mockReturnValue(900),
      getRefreshTtlSeconds: jest.fn().mockReturnValue(86400),
    } as unknown as jest.Mocked<ITokenServicePort>;
    const guardedLogin = new LoginUseCase(
      loginUserRepo,
      loginRefreshRepo,
      loginHasher,
      loginTokens,
      mutableClock,
      idGenerator,
      tracker,
    );

    for (let i = 0; i < 5; i += 1) {
      await expect(guardedLogin.execute({ email: 'sarah@exemple.fr', password: 'wrong' })).rejects.toThrow(
        InvalidCredentialsError,
      );
    }
    await expect(guardedLogin.execute({ email: 'sarah@exemple.fr', password: 'wrong' })).rejects.toThrow(
      LoginRateLimitError,
    );
    currentTime = new Date(currentTime.getTime() + 61_000);
    loginHasher.verify.mockResolvedValueOnce(true);
    const loginOk = await guardedLogin.execute({ email: 'sarah@exemple.fr', password: 'ok' });
    expect(loginOk.accessToken).toBe('acc');

    const refreshRepo = {
      findByTokenHash: jest.fn().mockResolvedValue(null),
      revokeFamily: jest.fn(),
    } as unknown as jest.Mocked<IRefreshSessionRepository>;
    const tokenService = {
      hashRefreshToken: jest.fn().mockReturnValue('hash'),
    } as unknown as jest.Mocked<ITokenServicePort>;
    const logout = new LogoutUseCase(refreshRepo, tokenService, clock);
    await expect(logout.execute({ userId: 'user-1', refreshToken: 'missing' })).rejects.toThrow(
      InvalidRefreshTokenError,
    );
  });

  it('SmtpOtpEmailSenderAdapter sends SMTP payload without logging OTP code or email (R7)', async () => {
    const receivedCommands: string[] = [];
    const server = net.createServer((socket) => {
      socket.write('220 mailpit.local ESMTP\r\n');
      let inData = false;
      let buffer = '';
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        if (inData) {
          if (buffer.includes('\r\n.\r\n')) {
            receivedCommands.push('DATA_BODY');
            buffer = '';
            inData = false;
            socket.write('250 OK\r\n');
          }
          return;
        }
        const lines = buffer.split('\r\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          receivedCommands.push(line);
          if (line.startsWith('EHLO')) socket.write('250-mailpit\r\n250 OK\r\n');
          else if (line.startsWith('MAIL FROM')) socket.write('250 OK\r\n');
          else if (line.startsWith('RCPT TO')) socket.write('250 OK\r\n');
          else if (line === 'DATA') {
            inData = true;
            socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          } else if (line === 'QUIT') {
            socket.write('221 Bye\r\n');
            socket.end();
          }
        }
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as net.AddressInfo;

    const logs: string[] = [];
    const logger = new PiiRedactingLogger((line) => logs.push(line), 'production');
    const configService = {
      get: jest.fn((key: keyof EnvConfig) => {
        const values: Record<string, unknown> = {
          SMTP_HOST: '127.0.0.1',
          SMTP_PORT: address.port,
          SMTP_SECURE: false,
          SMTP_USER: '',
          SMTP_PASS: '',
          SMTP_FROM: 'no-reply@oanyeh.local',
        };
        return values[key];
      }),
    } as unknown as ConfigService<EnvConfig, true>;

    try {
      const adapter = new SmtpOtpEmailSenderAdapter(configService, logger);
      await adapter.sendOtpEmail({
        toEmail: 'sarah@exemple.fr',
        code: '739104',
        expiresInMinutes: 15,
      });

      expect(receivedCommands).toContain('MAIL FROM:<no-reply@oanyeh.local>');
      expect(receivedCommands).toContain('RCPT TO:<sarah@exemple.fr>');
      expect(receivedCommands).toContain('DATA_BODY');
      expect(logs).toHaveLength(1);
      expect(logs[0]).not.toContain('739104');
      expect(logs[0]).not.toContain('sarah@exemple.fr');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
