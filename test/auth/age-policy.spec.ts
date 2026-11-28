import { UnderageNotAllowedError } from '../../src/modules/auth/domain/errors/auth.errors';
import { AgePolicy } from '../../src/modules/auth/domain/policies/age.policy';
import { BirthDate } from '../../src/modules/auth/domain/value-objects/birth-date.vo';
import { ValidationDomainError } from '../../src/shared/domain/domain-error';

describe('AgePolicy (R4 - 18+ UTC)', () => {
  it('accepts an exact 18th birthday in UTC', () => {
    const birthDate = BirthDate.fromIsoDateString('2008-11-28');
    const nowUtc = new Date('2026-11-28T00:00:00.000Z');

    expect(AgePolicy.calculateAgeInYearsUtc(birthDate, nowUtc)).toBe(18);
    expect(AgePolicy.isAdult(birthDate, nowUtc)).toBe(true);
    expect(() => AgePolicy.assertAdult(birthDate, nowUtc)).not.toThrow();
  });

  it('rejects 17 years and 364 days in UTC (one day before 18th birthday)', () => {
    const birthDate = BirthDate.fromIsoDateString('2008-11-29');
    const nowUtc = new Date('2026-11-28T23:59:59.999Z');

    expect(AgePolicy.calculateAgeInYearsUtc(birthDate, nowUtc)).toBe(17);
    expect(AgePolicy.isAdult(birthDate, nowUtc)).toBe(false);
    expect(() => AgePolicy.assertAdult(birthDate, nowUtc)).toThrow(UnderageNotAllowedError);

    try {
      AgePolicy.assertAdult(birthDate, nowUtc);
    } catch (error) {
      expect(error).toBeInstanceOf(UnderageNotAllowedError);
      expect((error as UnderageNotAllowedError).statusCode).toBe(403);
      expect((error as UnderageNotAllowedError).errorCode).toBe('UNDERAGE_NOT_ALLOWED');
    }
  });

  it('accepts the exact next UTC day when turning 18', () => {
    const birthDate = BirthDate.fromIsoDateString('2008-11-29');
    const nowUtc = new Date('2026-11-29T00:00:00.000Z');

    expect(AgePolicy.calculateAgeInYearsUtc(birthDate, nowUtc)).toBe(18);
    expect(() => AgePolicy.assertAdult(birthDate, nowUtc)).not.toThrow();
  });

  it('handles leap-day births (Feb 29) strictly in UTC', () => {
    const birthDate = BirthDate.fromIsoDateString('2008-02-29');

    const dayBefore = new Date('2026-02-28T23:59:59.999Z');
    expect(AgePolicy.isAdult(birthDate, dayBefore)).toBe(false);
    expect(() => AgePolicy.assertAdult(birthDate, dayBefore)).toThrow(UnderageNotAllowedError);

    const dayAfter = new Date('2026-03-01T00:00:00.000Z');
    expect(AgePolicy.isAdult(birthDate, dayAfter)).toBe(true);
    expect(() => AgePolicy.assertAdult(birthDate, dayAfter)).not.toThrow();
  });

  it('rejects future birth dates as underage', () => {
    const birthDate = BirthDate.fromIsoDateString('2030-01-01');
    const nowUtc = new Date('2026-11-28T12:00:00.000Z');

    expect(() => AgePolicy.assertAdult(birthDate, nowUtc)).toThrow(UnderageNotAllowedError);
  });

  it('rejects invalid calendar dates in BirthDate VO', () => {
    expect(() => BirthDate.fromIsoDateString('2001-02-29')).toThrow(ValidationDomainError);
    expect(() => BirthDate.fromIsoDateString('2000-04-31')).toThrow(ValidationDomainError);
    expect(() => BirthDate.fromIsoDateString('1997/05/14')).toThrow(ValidationDomainError);
  });
});
