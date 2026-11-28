import { DailyQuotaPolicy } from '../../src/modules/matching/domain/policies/daily-quota.policy';
import { DailySuggestionLimitReachedError } from '../../src/modules/matching/domain/errors/matching.errors';
import { ValidationDomainError } from '../../src/shared/domain/domain-error';

describe('DailyQuotaPolicy', () => {
  it('defaults to 5 and validates limit bounds (1..50)', () => {
    const defaultPolicy = new DailyQuotaPolicy();
    expect(defaultPolicy.getDailyLimit()).toBe(5);

    const customPolicy = new DailyQuotaPolicy(10);
    expect(customPolicy.getDailyLimit()).toBe(10);

    expect(() => new DailyQuotaPolicy(0)).toThrow(ValidationDomainError);
    expect(() => new DailyQuotaPolicy(51)).toThrow(ValidationDomainError);
    expect(() => new DailyQuotaPolicy(2.5)).toThrow(ValidationDomainError);
  });

  it('computes remaining slots and remaining quota safely', () => {
    const policy = new DailyQuotaPolicy(5);

    expect(policy.computeRemainingSlots(0)).toBe(5);
    expect(policy.computeRemainingSlots(3)).toBe(2);
    expect(policy.computeRemainingSlots(5)).toBe(0);
    expect(policy.computeRemainingSlots(8)).toBe(0);
    expect(policy.computeRemainingSlots(-1)).toBe(5);

    expect(policy.computeRemainingQuota(0)).toBe(5);
    expect(policy.computeRemainingQuota(4)).toBe(1);
    expect(policy.computeRemainingQuota(5)).toBe(0);
    expect(policy.computeRemainingQuota(7)).toBe(0);
  });

  it('throws DailySuggestionLimitReachedError when decisions reach or exceed daily limit', () => {
    const policy = new DailyQuotaPolicy(5);

    expect(() => policy.assertCanSubmitDecision(0)).not.toThrow();
    expect(() => policy.assertCanSubmitDecision(4)).not.toThrow();
    expect(() => policy.assertCanSubmitDecision(5)).toThrow(DailySuggestionLimitReachedError);
    expect(() => policy.assertCanSubmitDecision(6)).toThrow(DailySuggestionLimitReachedError);
  });

  it('computes UTC day bounds and rejects invalid UTC date strings', () => {
    const bounds = DailyQuotaPolicy.toUtcDayBounds('2026-11-28');
    expect(bounds.suggestionDate.toISOString()).toBe('2026-11-28T00:00:00.000Z');
    expect(bounds.dayStart.toISOString()).toBe('2026-11-28T00:00:00.000Z');
    expect(bounds.dayEnd.toISOString()).toBe('2026-11-29T00:00:00.000Z');

    expect(() => DailyQuotaPolicy.toUtcDayBounds('not-a-date')).toThrow(ValidationDomainError);
  });
});
