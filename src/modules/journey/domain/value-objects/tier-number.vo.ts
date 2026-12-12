import { InvalidTierNumberError } from '../errors/journey.errors';

export const MIN_TIER_NUMBER = 1;
export const MAX_TIER_NUMBER = 30;
export const TOTAL_TIERS = 30;
export const MIN_QUESTIONS_PER_TIER = 5;
export const TIER_ONE_QUESTIONS_COUNT = 5;
export const DEFAULT_QUESTIONS_PER_TIER = 10;
export const DAILY_TIER_LIMIT = 2;

export function questionsCountForTier(tierNumber: number): number {
  return tierNumber === MIN_TIER_NUMBER
    ? TIER_ONE_QUESTIONS_COUNT
    : DEFAULT_QUESTIONS_PER_TIER;
}

export function normalizeUuid(value: string): string {
  return value.trim().toLowerCase();
}

export class TierNumber {
  private constructor(public readonly value: number) {}

  static create(raw: number): TierNumber {
    if (!Number.isInteger(raw) || raw < MIN_TIER_NUMBER || raw > MAX_TIER_NUMBER) {
      throw new InvalidTierNumberError(raw);
    }
    return new TierNumber(raw);
  }
}
