import { ValidationDomainError } from '../../../../shared/domain/domain-error';

export class DisplayName {
  static readonly MIN_LENGTH = 2;
  static readonly MAX_LENGTH = 40;

  private constructor(readonly value: string) {}

  static create(raw: string): DisplayName {
    const trimmed = raw.trim();
    if (trimmed.length < DisplayName.MIN_LENGTH || trimmed.length > DisplayName.MAX_LENGTH) {
      throw new ValidationDomainError(
        `Le prénom ou pseudo doit contenir entre ${DisplayName.MIN_LENGTH} et ${DisplayName.MAX_LENGTH} caractères.`,
      );
    }
    return new DisplayName(trimmed);
  }
}
