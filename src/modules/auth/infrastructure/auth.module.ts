import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EnvConfig } from '../../../shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../../shared/domain/ports/domain-event-bus.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PiiRedactingLogger } from '../../../shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { GetMeUseCase } from '../application/use-cases/get-me.use-case';
import { LoginUseCase } from '../application/use-cases/login.use-case';
import { LogoutAllUseCase } from '../application/use-cases/logout-all.use-case';
import { LogoutUseCase } from '../application/use-cases/logout.use-case';
import { RefreshSessionUseCase } from '../application/use-cases/refresh-session.use-case';
import { RegisterUseCase } from '../application/use-cases/register.use-case';
import { ResendVerificationUseCase } from '../application/use-cases/resend-verification.use-case';
import { VerifyContactUseCase } from '../application/use-cases/verify-contact.use-case';
import { IAuthUnitOfWork } from '../domain/ports/auth-unit-of-work.port';
import { ILoginAttemptTrackerPort } from '../domain/ports/login-attempt-tracker.port';
import { IOtpCodeGeneratorPort } from '../domain/ports/otp-code-generator.port';
import { IOtpEmailSenderPort } from '../domain/ports/otp-email-sender.port';
import { IPasswordHasherPort } from '../domain/ports/password-hasher.port';
import { IRefreshSessionRepository } from '../domain/ports/refresh-session.repository.port';
import { ITokenServicePort } from '../domain/ports/token-service.port';
import { IUserAccountRepository } from '../domain/ports/user-account.repository.port';
import { IVerificationCodeRepository } from '../domain/ports/verification-code.repository.port';
import { AuthController } from '../presentation/controllers/auth.controller';
import { CryptoOtpCodeGeneratorAdapter } from './adapters/crypto-otp-code-generator.adapter';
import { InMemoryLoginAttemptTrackerAdapter } from './adapters/in-memory-login-attempt-tracker.adapter';
import { JwtTokenServiceAdapter } from './adapters/jwt-token-service.adapter';
import { ScryptPasswordHasherAdapter } from './adapters/scrypt-password-hasher.adapter';
import { SmtpOtpEmailSenderAdapter } from './adapters/smtp-otp-email-sender.adapter';
import {
  AUTH_UNIT_OF_WORK,
  LOGIN_ATTEMPT_TRACKER_PORT,
  OTP_CODE_GENERATOR_PORT,
  OTP_EMAIL_SENDER_PORT,
  PASSWORD_HASHER_PORT,
  REFRESH_SESSION_REPOSITORY,
  TOKEN_SERVICE_PORT,
  USER_ACCOUNT_REPOSITORY,
  USER_CONSENT_REPOSITORY,
  VERIFICATION_CODE_REPOSITORY,
} from './auth.tokens';
import { PrismaAuthUnitOfWork } from './prisma/prisma-auth-unit-of-work';
import { PrismaRefreshSessionRepository } from './prisma/prisma-refresh-session.repository';
import { PrismaUserAccountRepository } from './prisma/prisma-user-account.repository';
import { PrismaUserConsentRepository } from './prisma/prisma-user-consent.repository';
import { PrismaVerificationCodeRepository } from './prisma/prisma-verification-code.repository';

@Module({
  controllers: [AuthController],
  providers: [
    {
      provide: USER_ACCOUNT_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaUserAccountRepository(prisma),
    },
    {
      provide: REFRESH_SESSION_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaRefreshSessionRepository(prisma),
    },
    {
      provide: VERIFICATION_CODE_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaVerificationCodeRepository(prisma),
    },
    {
      provide: USER_CONSENT_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaUserConsentRepository(prisma),
    },
    {
      provide: AUTH_UNIT_OF_WORK,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaAuthUnitOfWork(prisma),
    },
    {
      provide: PASSWORD_HASHER_PORT,
      useFactory: () => new ScryptPasswordHasherAdapter(),
    },
    {
      provide: TOKEN_SERVICE_PORT,
      inject: [JwtService, ConfigService],
      useFactory: (jwtService: JwtService, configService: ConfigService<EnvConfig, true>) =>
        new JwtTokenServiceAdapter(jwtService, configService),
    },
    {
      provide: OTP_CODE_GENERATOR_PORT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) =>
        new CryptoOtpCodeGeneratorAdapter(configService.get('JWT_ACCESS_SECRET', { infer: true })),
    },
    {
      provide: OTP_EMAIL_SENDER_PORT,
      inject: [ConfigService, PiiRedactingLogger],
      useFactory: (configService: ConfigService<EnvConfig, true>, logger: PiiRedactingLogger) =>
        new SmtpOtpEmailSenderAdapter(configService, logger),
    },
    {
      provide: LOGIN_ATTEMPT_TRACKER_PORT,
      useFactory: () => new InMemoryLoginAttemptTrackerAdapter(),
    },
    {
      provide: RegisterUseCase,
      inject: [
        USER_ACCOUNT_REPOSITORY,
        AUTH_UNIT_OF_WORK,
        PASSWORD_HASHER_PORT,
        OTP_CODE_GENERATOR_PORT,
        OTP_EMAIL_SENDER_PORT,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        userAccounts: IUserAccountRepository,
        unitOfWork: IAuthUnitOfWork,
        passwordHasher: IPasswordHasherPort,
        otpCodeGenerator: IOtpCodeGeneratorPort,
        otpEmailSender: IOtpEmailSenderPort,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new RegisterUseCase(
          userAccounts,
          unitOfWork,
          passwordHasher,
          otpCodeGenerator,
          otpEmailSender,
          clock,
          idGenerator,
        ),
    },
    {
      provide: VerifyContactUseCase,
      inject: [
        USER_ACCOUNT_REPOSITORY,
        VERIFICATION_CODE_REPOSITORY,
        AUTH_UNIT_OF_WORK,
        OTP_CODE_GENERATOR_PORT,
        TOKEN_SERVICE_PORT,
        DOMAIN_EVENT_BUS,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        userAccounts: IUserAccountRepository,
        verificationCodes: IVerificationCodeRepository,
        unitOfWork: IAuthUnitOfWork,
        otpCodeGenerator: IOtpCodeGeneratorPort,
        tokenService: ITokenServicePort,
        eventBus: IDomainEventBus,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new VerifyContactUseCase(
          userAccounts,
          verificationCodes,
          unitOfWork,
          otpCodeGenerator,
          tokenService,
          eventBus,
          clock,
          idGenerator,
        ),
    },
    {
      provide: ResendVerificationUseCase,
      inject: [
        USER_ACCOUNT_REPOSITORY,
        VERIFICATION_CODE_REPOSITORY,
        AUTH_UNIT_OF_WORK,
        OTP_CODE_GENERATOR_PORT,
        OTP_EMAIL_SENDER_PORT,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        userAccounts: IUserAccountRepository,
        verificationCodes: IVerificationCodeRepository,
        unitOfWork: IAuthUnitOfWork,
        otpCodeGenerator: IOtpCodeGeneratorPort,
        otpEmailSender: IOtpEmailSenderPort,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new ResendVerificationUseCase(
          userAccounts,
          verificationCodes,
          unitOfWork,
          otpCodeGenerator,
          otpEmailSender,
          clock,
          idGenerator,
        ),
    },
    {
      provide: LoginUseCase,
      inject: [
        USER_ACCOUNT_REPOSITORY,
        REFRESH_SESSION_REPOSITORY,
        PASSWORD_HASHER_PORT,
        TOKEN_SERVICE_PORT,
        CLOCK_PORT,
        ID_GENERATOR,
        LOGIN_ATTEMPT_TRACKER_PORT,
      ],
      useFactory: (
        userAccounts: IUserAccountRepository,
        refreshSessions: IRefreshSessionRepository,
        passwordHasher: IPasswordHasherPort,
        tokenService: ITokenServicePort,
        clock: IClock,
        idGenerator: IIdGenerator,
        loginAttemptTracker: ILoginAttemptTrackerPort,
      ) =>
        new LoginUseCase(
          userAccounts,
          refreshSessions,
          passwordHasher,
          tokenService,
          clock,
          idGenerator,
          loginAttemptTracker,
        ),
    },
    {
      provide: RefreshSessionUseCase,
      inject: [
        USER_ACCOUNT_REPOSITORY,
        REFRESH_SESSION_REPOSITORY,
        AUTH_UNIT_OF_WORK,
        TOKEN_SERVICE_PORT,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        userAccounts: IUserAccountRepository,
        refreshSessions: IRefreshSessionRepository,
        unitOfWork: IAuthUnitOfWork,
        tokenService: ITokenServicePort,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new RefreshSessionUseCase(
          userAccounts,
          refreshSessions,
          unitOfWork,
          tokenService,
          clock,
          idGenerator,
        ),
    },
    {
      provide: LogoutUseCase,
      inject: [REFRESH_SESSION_REPOSITORY, TOKEN_SERVICE_PORT, CLOCK_PORT],
      useFactory: (
        refreshSessions: IRefreshSessionRepository,
        tokenService: ITokenServicePort,
        clock: IClock,
      ) => new LogoutUseCase(refreshSessions, tokenService, clock),
    },
    {
      provide: LogoutAllUseCase,
      inject: [REFRESH_SESSION_REPOSITORY, CLOCK_PORT],
      useFactory: (refreshSessions: IRefreshSessionRepository, clock: IClock) =>
        new LogoutAllUseCase(refreshSessions, clock),
    },
    {
      provide: GetMeUseCase,
      inject: [USER_ACCOUNT_REPOSITORY],
      useFactory: (userAccounts: IUserAccountRepository) => new GetMeUseCase(userAccounts),
    },
  ],
  exports: [
    USER_ACCOUNT_REPOSITORY,
    REFRESH_SESSION_REPOSITORY,
    PASSWORD_HASHER_PORT,
    TOKEN_SERVICE_PORT,
    OTP_EMAIL_SENDER_PORT,
  ],
})
export class AuthModule {}
