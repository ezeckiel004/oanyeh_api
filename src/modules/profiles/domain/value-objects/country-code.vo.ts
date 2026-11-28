import { ValidationDomainError } from '../../../../shared/domain/domain-error';

const COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;

export class CountryCode {
  private constructor(readonly value: string) {}

  static create(raw: string): CountryCode {
    const normalized = raw.trim().toUpperCase();
    if (!COUNTRY_CODE_REGEX.test(normalized)) {
      throw new ValidationDomainError(
        'Le code pays doit être un code ISO 3166-1 alpha-2 valide (ex: FR).',
      );
    }
    return new CountryCode(normalized);
  }
}
