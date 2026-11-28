import { ValidationDomainError } from '../../../../shared/domain/domain-error';
import { DailySuggestionLimitReachedError } from '../errors/matching.errors';

export interface UtcDayBounds {
  suggestionDate: Date;
  dayStart: Date;
  dayEnd: Date;
}

/**
 * Pure policy enforcing daily UTC suggestion generation and decision quotas.
 */
export class DailyQuotaPolicy {
  static readonly DEFAULT_DAILY_LIMIT = 5;
  static readonly MIN_DAILY_LIMIT = 1;
  static readonly MAX_DAILY_LIMIT = 50;

  private readonly dailyLimit: number;

  constructor(dailyLimit: number = DailyQuotaPolicy.DEFAULT_DAILY_LIMIT) {
    if (
      !Number.isInteger(dailyLimit) ||
      dailyLimit < DailyQuotaPolicy.MIN_DAILY_LIMIT ||
      dailyLimit > DailyQuotaPolicy.MAX_DAILY_LIMIT
    ) {
      throw new ValidationDomainError(
        `La limite quotidienne de suggestions doit être un entier compris entre ${DailyQuotaPolicy.MIN_DAILY_LIMIT} et ${DailyQuotaPolicy.MAX_DAILY_LIMIT}.`,
      );
    }
    this.dailyLimit = dailyLimit;
  }

  getDailyLimit(): number {
    return this.dailyLimit;
  }

  computeRemainingSlots(existingSuggestionsCount: number): number {
    return Math.max(0, this.dailyLimit - Math.max(0, existingSuggestionsCount));
  }

  computeRemainingQuota(decisionsTodayCount: number): number {
    return Math.max(0, this.dailyLimit - Math.max(0, decisionsTodayCount));
  }

  assertCanSubmitDecision(decisionsTodayCount: number): void {
    if (decisionsTodayCount >= this.dailyLimit) {
      throw new DailySuggestionLimitReachedError();
    }
  }

  static toUtcDayBounds(utcDateString: string): UtcDayBounds {
    const dayStart = new Date(`${utcDateString}T00:00:00.000Z`);
    if (Number.isNaN(dayStart.getTime())) {
      throw new ValidationDomainError('Date UTC de suggestion invalide.');
    }
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    return {
      suggestionDate: new Date(dayStart.getTime()),
      dayStart,
      dayEnd,
    };
  }
}
