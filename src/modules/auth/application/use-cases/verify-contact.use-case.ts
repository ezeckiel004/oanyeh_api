import { ValidationDomainError } from '../../../../shared/domain/domain-error';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { AccountStatusChangedEvent } from '../../../../shared/events/account.events';
import {
  InvalidVerificationCodeError,
  OtpAttemptsExceededError,
} from '../../domain/errors/auth.errors';
import { OtpPolicy } from '../../domain/policies/otp.policy';
import { IAuthUnitOfWork } from '../../domain/ports/auth-unit-of-work.port';
import { IOtpCodeGeneratorPort } from '../../domain/ports/otp-code-generator.port';
import { ITokenServicePort } from '../../domain/ports/token-service.port';
import { IUserAccountRepository } from '../../domain/ports/user-account.repository.port';
import { IVerificationCodeRepository } from '../../domain/ports/verification-code.repository.port';
import { Email } from '../../domain/value-objects/email.vo';
import { OtpCode } from '../../domain/value-objects/otp-code.vo';
import { AuthTokensOutput, VerifyContactInput } from '../dtos/auth.dtos';
import { prepareSessionTokens } from '../mappers/auth-token.helper';

export class VerifyContactUseCase {
  constructor(
    private readonly userAccounts: IUserAccountRepository,
    private readonly verificationCodes: IVerificationCodeRepository,
    private readonly unitOfWork: IAuthUnitOfWork,
    private readonly otpCodeGenerator: IOtpCodeGeneratorPort,
    private readonly tokenService: ITokenServicePort,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: VerifyContactInput): Promise<AuthTokensOutput> {
    if (input.channel !== 'EMAIL') {
      throw new ValidationDomainError('Seule la vérification par e-mail est supportée.');
    }

    const email = Email.create(input.email);
    const otp = OtpCode.create(input.code);
    const now = this.clock.now();

    const user = await this.userAccounts.findByEmail(email.value);
    if (!user || user.isDisabled()) {
      throw new InvalidVerificationCodeError();
    }

    const latestCode = await this.verificationCodes.findLatestActive(user.id, 'EMAIL');
    if (!latestCode || OtpPolicy.isExpired(latestCode.expiresAt, now)) {
      throw new InvalidVerificationCodeError();
    }

    if (OtpPolicy.hasExceededMaxAttempts(latestCode.attempts)) {
      throw new OtpAttemptsExceededError();
    }

    const isValid = this.otpCodeGenerator.verifyCode(latestCode.id, otp.value, latestCode.codeHash);
    if (!isValid) {
      const updatedAttempts = await this.verificationCodes.incrementAttempts(latestCode.id);
      if (OtpPolicy.hasExceededMaxAttempts(updatedAttempts)) {
        throw new OtpAttemptsExceededError();
      }
      throw new InvalidVerificationCodeError();
    }

    const familyId = this.idGenerator.nextUuid();

    const verifiedUser = await this.unitOfWork.runInTransaction(async (ctx) => {
      await ctx.verificationCodes.markConsumed(latestCode.id, now);
      return ctx.users.markEmailVerifiedAndActive(user.id, now);
    });

    const prepared = await prepareSessionTokens(
      verifiedUser,
      familyId,
      now,
      this.idGenerator,
      this.tokenService,
    );

    await this.unitOfWork.runInTransaction(async (ctx) => {
      await ctx.refreshSessions.create(prepared.sessionInput);
    });

    await this.eventBus.publish(
      new AccountStatusChangedEvent(
        {
          userId: verifiedUser.id,
          status: verifiedUser.status,
        },
        undefined,
        now,
      ),
    );

    return prepared.response;
  }
}
