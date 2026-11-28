import { UnderageNotAllowedError } from '../errors/auth.errors';
import { BirthDate } from '../value-objects/birth-date.vo';

export class AgePolicy {
  static readonly MINIMUM_AGE_YEARS = 18;

  static calculateAgeInYearsUtc(birthDate: BirthDate, nowUtc: Date): number {
    let age = nowUtc.getUTCFullYear() - birthDate.getUtcYear();
    const currentMonth = nowUtc.getUTCMonth();
    const currentDay = nowUtc.getUTCDate();

    if (
      currentMonth < birthDate.getUtcMonth() ||
      (currentMonth === birthDate.getUtcMonth() && currentDay < birthDate.getUtcDay())
    ) {
      age -= 1;
    }

    return age;
  }

  static isAdult(birthDate: BirthDate, nowUtc: Date): boolean {
    return AgePolicy.calculateAgeInYearsUtc(birthDate, nowUtc) >= AgePolicy.MINIMUM_AGE_YEARS;
  }

  static assertAdult(birthDate: BirthDate, nowUtc: Date): void {
    if (!AgePolicy.isAdult(birthDate, nowUtc)) {
      throw new UnderageNotAllowedError();
    }
  }
}
