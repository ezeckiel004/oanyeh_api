import { ValidationDomainError } from '../../../../shared/domain/domain-error';

export const MIN_SUMMARY_TIER_NUMBER = 1;
export const MAX_SUMMARY_TIER_NUMBER = 30;
export const MIN_CONVERGENCE_PERCENTAGE = 0;
export const MAX_CONVERGENCE_PERCENTAGE = 100;
export const MAX_HEADLINE_LENGTH = 120;
export const MAX_SUMMARY_TEXT_LENGTH = 1000;
export const MAX_FAILURE_REASON_LENGTH = 255;
export const MAX_SHARED_POINTS = 5;
export const MAX_TOPICS_TO_EXPLORE = 5;
export const MAX_SUGGESTED_ICEBREAKERS = 3;

export function normalizeUuid(value: string): string {
  return value.trim().toLowerCase();
}

export class SummaryTierNumber {
  private constructor(public readonly value: number) {}

  static create(raw: number): SummaryTierNumber {
    if (!Number.isInteger(raw) || raw < MIN_SUMMARY_TIER_NUMBER || raw > MAX_SUMMARY_TIER_NUMBER) {
      throw new ValidationDomainError(
        `Le numéro de palier doit être un entier compris entre ${MIN_SUMMARY_TIER_NUMBER} et ${MAX_SUMMARY_TIER_NUMBER}.`,
        { tierNumber: raw },
      );
    }
    return new SummaryTierNumber(raw);
  }
}

export class ConvergencePercentage {
  private constructor(public readonly value: number) {}

  static create(raw: number): ConvergencePercentage {
    if (!Number.isFinite(raw)) {
      throw new ValidationDomainError('L’indice de convergence doit être un nombre valide.');
    }
    const clamped = Math.max(
      MIN_CONVERGENCE_PERCENTAGE,
      Math.min(MAX_CONVERGENCE_PERCENTAGE, Math.round(raw)),
    );
    return new ConvergencePercentage(clamped);
  }
}
