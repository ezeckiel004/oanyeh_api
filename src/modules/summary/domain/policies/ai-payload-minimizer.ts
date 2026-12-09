import {
  FaithPreference,
  QuestionCategory,
  SummaryAnswerRecord,
  SummaryQuestionRecord,
  SummaryQuestionVariantRecord,
} from '../entities/summary-types';
import { normalizeUuid } from '../value-objects/summary-values.vo';

export interface MinimizedParticipantAnswer {
  participantLabel: 'Participant A' | 'Participant B';
  selectedOptionKey: string | null;
  selectedOptionLabel: string | null;
  textResponse: string | null;
}

export interface MinimizedQuestionPair {
  orderIndex: number;
  category: QuestionCategory;
  promptText: string;
  participantA: MinimizedParticipantAnswer;
  participantB: MinimizedParticipantAnswer;
}

export interface MinimizedAiSummaryPayload {
  tierNumber: number;
  faithMode: FaithPreference;
  language: 'fr';
  items: MinimizedQuestionPair[];
}

export interface MinimizeSummaryInput {
  journeyId?: string;
  tierNumber: number;
  faithMode: FaithPreference;
  participantAId: string;
  participantBId: string;
  participantAMetadata?: Record<string, unknown>;
  participantBMetadata?: Record<string, unknown>;
  questions: readonly SummaryQuestionRecord[];
  answers: readonly SummaryAnswerRecord[];
}

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_PATTERN = /(?:\+?\d[\d\s().-]{6,}\d)/g;

/**
 * R7: Strips all participant PII (userId, displayName, email, city, phone, birthDate)
 * before sending tier responses to any AI summary adapter.
 */
export class AiPayloadMinimizer {
  static minimize(input: MinimizeSummaryInput): MinimizedAiSummaryPayload {
    const participantAId = normalizeUuid(input.participantAId);
    const participantBId = normalizeUuid(input.participantBId);

    const answerLookup = new Map<string, SummaryAnswerRecord>();
    for (const answer of input.answers) {
      const key = `${normalizeUuid(answer.journeyQuestionId)}:${normalizeUuid(answer.authorUserId)}`;
      answerLookup.set(key, answer);
    }

    const sortedQuestions = [...input.questions].sort((a, b) => a.orderIndex - b.orderIndex);

    const items: MinimizedQuestionPair[] = sortedQuestions.map((question) => {
      const variant = AiPayloadMinimizer.selectVariant(question.variants, input.faithMode);
      const qId = normalizeUuid(question.journeyQuestionId);
      const rawAnswerA = answerLookup.get(`${qId}:${participantAId}`);
      const rawAnswerB = answerLookup.get(`${qId}:${participantBId}`);

      return {
        orderIndex: question.orderIndex,
        category: question.category,
        promptText: variant.promptText,
        participantA: AiPayloadMinimizer.toMinimizedAnswer(
          'Participant A',
          rawAnswerA,
          variant,
          question.variants,
        ),
        participantB: AiPayloadMinimizer.toMinimizedAnswer(
          'Participant B',
          rawAnswerB,
          variant,
          question.variants,
        ),
      };
    });

    return {
      tierNumber: input.tierNumber,
      faithMode: input.faithMode,
      language: 'fr',
      items,
    };
  }

  static sanitizeFreeText(rawText: string | null | undefined): string | null {
    if (typeof rawText !== 'string') {
      return null;
    }
    const trimmed = rawText.trim();
    if (trimmed.length === 0) {
      return null;
    }
    return trimmed
      .replace(EMAIL_PATTERN, '[email masqué]')
      .replace(PHONE_PATTERN, '[numéro masqué]');
  }

  private static toMinimizedAnswer(
    participantLabel: 'Participant A' | 'Participant B',
    answer: SummaryAnswerRecord | undefined,
    preferredVariant: SummaryQuestionVariantRecord,
    allVariants: readonly SummaryQuestionVariantRecord[],
  ): MinimizedParticipantAnswer {
    if (!answer) {
      return {
        participantLabel,
        selectedOptionKey: null,
        selectedOptionLabel: null,
        textResponse: null,
      };
    }

    const selectedOptionKey =
      typeof answer.selectedOptionKey === 'string' && answer.selectedOptionKey.trim().length > 0
        ? answer.selectedOptionKey.trim()
        : null;

    const selectedOptionLabel = selectedOptionKey
      ? AiPayloadMinimizer.resolveOptionLabel(selectedOptionKey, preferredVariant, allVariants)
      : null;

    return {
      participantLabel,
      selectedOptionKey,
      selectedOptionLabel,
      textResponse: AiPayloadMinimizer.sanitizeFreeText(answer.textResponse),
    };
  }

  private static resolveOptionLabel(
    optionKey: string,
    preferredVariant: SummaryQuestionVariantRecord,
    allVariants: readonly SummaryQuestionVariantRecord[],
  ): string | null {
    const preferredOption = preferredVariant.options.find((opt) => opt.optionKey === optionKey);
    if (preferredOption) {
      return preferredOption.label;
    }

    for (const variant of allVariants) {
      const fallbackOption = variant.options.find((opt) => opt.optionKey === optionKey);
      if (fallbackOption) {
        return fallbackOption.label;
      }
    }

    return null;
  }

  private static selectVariant(
    variants: readonly SummaryQuestionVariantRecord[],
    targetFaithMode: FaithPreference,
  ): SummaryQuestionVariantRecord {
    const preferred = variants.find((variant) => variant.faithMode === targetFaithMode);
    if (preferred) {
      return preferred;
    }
    const fallback = variants.find((variant) => variant.faithMode === 'WITHOUT_FAITH');
    if (fallback) {
      return fallback;
    }
    if (variants.length > 0) {
      return variants[0];
    }
    return {
      faithMode: targetFaithMode,
      promptText: '',
      options: [],
    };
  }
}
