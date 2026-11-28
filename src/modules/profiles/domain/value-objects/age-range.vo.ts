import { ValidationDomainError } from '../../../../shared/domain/domain-error';

export class AgeRange {
  static readonly MIN_AGE = 18;
  static readonly MAX_AGE = 99;

  private constructor(
    readonly min: number,
    readonly max: number,
  ) {}

  static create(min: number, max: number): AgeRange {
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      throw new ValidationDomainError("Les bornes de la tranche d'âge doivent être des entiers.");
    }
    if (min < AgeRange.MIN_AGE || max > AgeRange.MAX_AGE || min > max) {
      throw new ValidationDomainError(
        `La tranche d'âge doit être comprise entre ${AgeRange.MIN_AGE} et ${AgeRange.MAX_AGE} ans, avec un minimum inférieur ou égal au maximum.`,
      );
    }
    return new AgeRange(min, max);
  }
}
