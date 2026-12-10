import { AnswerValidationError, InvalidAnswerTierNumberError } from '../errors/answers.errors';

export const MIN_TIER_NUMBER = 1;
export const MAX_TIER_NUMBER = 30;
export const MIN_QUESTIONS_PER_TIER = 5;
export const DAILY_TIER_LIMIT = 2;
export const MAX_ANSWER_OPTION_KEY_LENGTH = 64;
export const MAX_ANSWER_TEXT_LENGTH = 600;

export function normalizeUuid(value: string): string {
  return value.trim().toLowerCase();
}

export class AnswerTierNumber {
  private constructor(public readonly value: number) {}

  static create(raw: number): AnswerTierNumber {
    if (!Number.isInteger(raw) || raw < MIN_TIER_NUMBER || raw > MAX_TIER_NUMBER) {
      throw new InvalidAnswerTierNumberError(raw);
    }
    return new AnswerTierNumber(raw);
  }
}

export class AnswerText {
  private constructor(public readonly value: string) {}

  static createOptional(raw: string | null | undefined): AnswerText | null {
    if (raw === null || raw === undefined) {
      return null;
    }

    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }

    if (trimmed.length > MAX_ANSWER_TEXT_LENGTH) {
      throw new AnswerValidationError(
        `La réponse libre ne peut pas dépasser ${MAX_ANSWER_TEXT_LENGTH} caractères.`,
        { maxLength: MAX_ANSWER_TEXT_LENGTH, actualLength: trimmed.length },
      );
    }

    return new AnswerText(trimmed);
  }
}
