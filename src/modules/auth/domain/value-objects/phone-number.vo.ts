import { ValidationDomainError } from '../../../../shared/domain/domain-error';

const E164_PATTERN = /^\+[1-9]\d{6,14}$/;

export class PhoneNumber {
  private constructor(public readonly value: string) {}

  static create(raw: string): PhoneNumber {
    const normalized = raw.trim();
    if (!E164_PATTERN.test(normalized)) {
      throw new ValidationDomainError(
        'Le numéro de téléphone doit être au format E.164 (ex: +33612345678).',
      );
    }
    return new PhoneNumber(normalized);
  }
}
