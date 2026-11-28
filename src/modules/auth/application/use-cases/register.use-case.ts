import { ValidationDomainError } from '../../../../shared/domain/domain-error';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { EmailAlreadyExistsError, PhoneAlreadyExistsError } from '../../domain/errors/auth.errors';
import { AgePolicy } from '../../domain/policies/age.policy';
import { OtpPolicy } from '../../domain/policies/otp.policy';
import { IAuthUnitOfWork } from '../../domain/ports/auth-unit-of-work.port';
import { IOtpCodeGeneratorPort } from '../../domain/ports/otp-code-generator.port';
import { IOtpEmailSenderPort } from '../../domain/ports/otp-email-sender.port';
import { IPasswordHasherPort } from '../../domain/ports/password-hasher.port';
import { IUserAccountRepository } from '../../domain/ports/user-account.repository.port';
import { BirthDate } from '../../domain/value-objects/birth-date.vo';
import { Email } from '../../domain/value-objects/email.vo';
import { PhoneNumber } from '../../domain/value-objects/phone-number.vo';
import { RegisterInput, RegisterOutput } from '../dtos/auth.dtos';

const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 128;

export class RegisterUseCase {
  constructor(
    private readonly userAccounts: IUserAccountRepository,
    private readonly unitOfWork: IAuthUnitOfWork,
    private readonly passwordHasher: IPasswordHasherPort,
    private readonly otpCodeGenerator: IOtpCodeGeneratorPort,
    private readonly otpEmailSender: IOtpEmailSenderPort,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: RegisterInput): Promise<RegisterOutput> {
    const email = Email.create(input.email);
    const phone =
      input.phoneE164 !== undefined && input.phoneE164 !== null && input.phoneE164.trim() !== ''
        ? PhoneNumber.create(input.phoneE164)
        : null;

    this.validatePassword(input.password);
    const acceptedTermsVersion = this.validatePolicyVersion(
      input.acceptedTermsVersion,
      "La version des conditions d'utilisation est requise.",
    );
    const acceptedPrivacyVersion = this.validatePolicyVersion(
      input.acceptedPrivacyVersion,
      'La version de la politique de confidentialité est requise.',
    );

    const birthDate = BirthDate.fromIsoDateString(input.birthDate);
    const now = this.clock.now();

    AgePolicy.assertAdult(birthDate, now);

    const existingByEmail = await this.userAccounts.findByEmail(email.value);
    if (existingByEmail) {
      throw new EmailAlreadyExistsError();
    }

    if (phone) {
      const existingByPhone = await this.userAccounts.findByPhoneE164(phone.value);
      if (existingByPhone) {
        throw new PhoneAlreadyExistsError();
      }
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const userId = this.idGenerator.nextUuid();
    const verificationId = this.idGenerator.nextUuid();
    const plainOtp = this.otpCodeGenerator.generateSixDigitCode();
    const codeHash = this.otpCodeGenerator.hashCode(verificationId, plainOtp);
    const expiresAt = OtpPolicy.computeExpiresAt(now);

    await this.unitOfWork.runInTransaction(async (ctx) => {
      await ctx.users.create({
        id: userId,
        email: email.value,
        phoneE164: phone ? phone.value : null,
        passwordHash,
        birthDate: birthDate.toDate(),
        createdAt: now,
      });

      await ctx.consents.createMany([
        {
          id: this.idGenerator.nextUuid(),
          userId,
          consentType: 'TERMS_OF_SERVICE',
          policyVersion: acceptedTermsVersion,
          grantedAt: now,
        },
        {
          id: this.idGenerator.nextUuid(),
          userId,
          consentType: 'PRIVACY_POLICY',
          policyVersion: acceptedPrivacyVersion,
          grantedAt: now,
        },
        {
          id: this.idGenerator.nextUuid(),
          userId,
          consentType: 'AGE_DECLARATION_18_PLUS',
          policyVersion: acceptedTermsVersion,
          grantedAt: now,
        },
      ]);

      await ctx.verificationCodes.create({
        id: verificationId,
        userId,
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

    return {
      userId,
      status: 'PENDING_VERIFICATION',
      verificationChannel: 'EMAIL',
      verificationExpiresAt: expiresAt.toISOString(),
    };
  }

  private validatePassword(password: string): void {
    if (
      typeof password !== 'string' ||
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      throw new ValidationDomainError(
        `Le mot de passe doit contenir entre ${MIN_PASSWORD_LENGTH} et ${MAX_PASSWORD_LENGTH} caractères.`,
      );
    }
  }

  private validatePolicyVersion(raw: string, errorMessage: string): string {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed.length === 0 || trimmed.length > 32) {
      throw new ValidationDomainError(errorMessage);
    }
    return trimmed;
  }
}
