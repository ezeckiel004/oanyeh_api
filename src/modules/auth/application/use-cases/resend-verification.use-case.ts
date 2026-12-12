import { ValidationDomainError } from '../../../../shared/domain/domain-error';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { OtpResendRateLimitError } from '../../domain/errors/auth.errors';
import { OtpPolicy } from '../../domain/policies/otp.policy';
import { IAuthUnitOfWork } from '../../domain/ports/auth-unit-of-work.port';
import { IOtpCodeGeneratorPort } from '../../domain/ports/otp-code-generator.port';
import { IOtpEmailSenderPort } from '../../domain/ports/otp-email-sender.port';
import { IUserAccountRepository } from '../../domain/ports/user-account.repository.port';
import { IVerificationCodeRepository } from '../../domain/ports/verification-code.repository.port';
import { Email } from '../../domain/value-objects/email.vo';
import { ResendVerificationInput } from '../dtos/auth.dtos';

export class ResendVerificationUseCase {
  constructor(
    private readonly userAccounts: IUserAccountRepository,
    private readonly verificationCodes: IVerificationCodeRepository,
    private readonly unitOfWork: IAuthUnitOfWork,
    private readonly otpCodeGenerator: IOtpCodeGeneratorPort,
    private readonly otpEmailSender: IOtpEmailSenderPort,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: ResendVerificationInput): Promise<void> {
    if (input.channel !== 'EMAIL') {
      throw new ValidationDomainError('Seule la vérification par e-mail est supportée.');
    }

    const email = Email.create(input.email);
    const user = await this.userAccounts.findByEmail(email.value);

    // Neutral response when account does not exist or is already verified/disabled (anti-enumeration)
    if (!user || user.status !== 'PENDING_VERIFICATION') {
      return;
    }

    const now = this.clock.now();
    const windowStart = OtpPolicy.computeResendWindowStart(now);
    const recentCount = await this.verificationCodes.countRecentSince(
      user.id,
      'EMAIL',
      windowStart,
    );

    if (recentCount >= OtpPolicy.MAX_RESENDS_IN_WINDOW) {
      throw new OtpResendRateLimitError();
    }

    if (recentCount > 0) {
      const cooldownCount = await this.verificationCodes.countRecentSince(
        user.id,
        'EMAIL',
        OtpPolicy.computeResendCooldownStart(now),
      );
      if (cooldownCount > 0) {
        throw new OtpResendRateLimitError();
      }
    }

    const verificationId = this.idGenerator.nextUuid();
    const plainOtp = this.otpCodeGenerator.generateSixDigitCode();
    const codeHash = this.otpCodeGenerator.hashCode(verificationId, plainOtp);
    const expiresAt = OtpPolicy.computeExpiresAt(now);

    await this.unitOfWork.runInTransaction(async (ctx) => {
      await ctx.verificationCodes.consumeAllActive(user.id, 'EMAIL', now);
      await ctx.verificationCodes.create({
        id: verificationId,
        userId: user.id,
        channel: 'EMAIL',
        target: email.value,
        codeHash,
        expiresAt,
        createdAt: now,
      });
    });

    await this.otpEmailSender.sendOtpEmail({
      toEmail: email.value,
      code: plainOtp,
      expiresInMinutes: OtpPolicy.TTL_MINUTES,
    });
  }
}
