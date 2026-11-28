import { ValidationDomainError } from '../../../../shared/domain/domain-error';

const OTP_PATTERN = /^\d{6}$/;

export class OtpCode {
  private constructor(public readonly value: string) {}

  static create(raw: string): OtpCode {
    const normalized = raw.trim();
    if (!OTP_PATTERN.test(normalized)) {
      throw new ValidationDomainError(
        'Le code de vérification doit contenir exactement 6 chiffres.',
      );
    }
    return new OtpCode(normalized);
  }
}
