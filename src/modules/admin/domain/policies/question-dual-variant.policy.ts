import {
  AdminQuestionRecord,
  AdminQuestionVariantRecord,
  FaithPreference,
  NormalizedQuestionOption,
  NormalizedQuestionVariant,
  QuestionType,
  QuestionVariantInput,
} from '../entities/admin.types';
import { InvalidQuestionVariantError } from '../errors/admin.errors';

export interface DualVariantValidationResult {
  withFaith: NormalizedQuestionVariant;
  withoutFaith: NormalizedQuestionVariant;
}

/**
 * R3 Policy: Every Question must carry two complete variants (WITH_FAITH and WITHOUT_FAITH).
 * Creation, variant updates, and publication to PUBLISHED are blocked if either variant is missing or invalid.
 */
export class QuestionDualVariantPolicy {
  static normalizeUuid(id: string): string {
    return id.trim().toLowerCase();
  }

  static normalizeCode(code: string): string {
    const trimmed = code.trim();
    if (trimmed.length === 0 || trimmed.length > 64) {
      throw new InvalidQuestionVariantError(
        'Le code de la question doit contenir entre 1 et 64 caractères.',
        { field: 'code' },
      );
    }
    return trimmed;
  }

  static assertValidTierNumber(tierNumber: number): void {
    if (!Number.isInteger(tierNumber) || tierNumber < 1 || tierNumber > 30) {
      throw new InvalidQuestionVariantError(
        'Le numéro de palier doit être un entier compris entre 1 et 30.',
        { field: 'tierNumber', tierNumber },
      );
    }
  }

  static validateDualVariants(
    questionType: QuestionType,
    withFaith: QuestionVariantInput | null | undefined,
    withoutFaith: QuestionVariantInput | null | undefined,
  ): DualVariantValidationResult {
    if (!withFaith || !withoutFaith) {
      throw new InvalidQuestionVariantError(
        'Les deux variantes WITH_FAITH et WITHOUT_FAITH sont obligatoires (R3).',
        {
          hasWithFaith: Boolean(withFaith),
          hasWithoutFaith: Boolean(withoutFaith),
        },
      );
    }

    return {
      withFaith: this.validateSingleVariant('WITH_FAITH', questionType, withFaith),
      withoutFaith: this.validateSingleVariant('WITHOUT_FAITH', questionType, withoutFaith),
    };
  }

  static assertCanPublish(question: AdminQuestionRecord): void {
    this.assertValidTierNumber(question.tierNumber);
    this.validateDualVariants(
      question.questionType,
      toVariantInput(question.withFaith),
      toVariantInput(question.withoutFaith),
    );
  }

  private static validateSingleVariant(
    faithMode: FaithPreference,
    questionType: QuestionType,
    variant: QuestionVariantInput,
  ): NormalizedQuestionVariant {
    const promptText = variant.promptText.trim();
    if (promptText.length < 5 || promptText.length > 500) {
      throw new InvalidQuestionVariantError(
        `Le texte de la variante ${faithMode} doit contenir entre 5 et 500 caractères.`,
        { faithMode, field: 'promptText' },
      );
    }

    let helperText: string | null = null;
    if (variant.helperText !== undefined && variant.helperText !== null) {
      const trimmedHelper = variant.helperText.trim();
      if (trimmedHelper.length > 300) {
        throw new InvalidQuestionVariantError(
          `Le texte d'aide de la variante ${faithMode} ne peut pas dépasser 300 caractères.`,
          { faithMode, field: 'helperText' },
        );
      }
      helperText = trimmedHelper.length > 0 ? trimmedHelper : null;
    }

    const rawOptions = Array.isArray(variant.options) ? variant.options : [];
    const normalizedOptions = this.validateOptions(faithMode, questionType, rawOptions);

    return {
      promptText,
      helperText,
      options: normalizedOptions,
    };
  }

  private static validateOptions(
    faithMode: FaithPreference,
    questionType: QuestionType,
    rawOptions: QuestionVariantInput['options'],
  ): NormalizedQuestionOption[] {
    if (questionType === 'OPEN_TEXT') {
      if (rawOptions.length > 0) {
        throw new InvalidQuestionVariantError(
          `Une question OPEN_TEXT ne doit pas contenir d'options (${faithMode}).`,
          { faithMode, field: 'options' },
        );
      }
      return [];
    }

    if (rawOptions.length < 2) {
      throw new InvalidQuestionVariantError(
        `La variante ${faithMode} doit contenir au moins 2 options pour le type ${questionType}.`,
        { faithMode, field: 'options', count: rawOptions.length },
      );
    }

    const seenKeys = new Set<string>();
    const seenOrderIndices = new Set<number>();
    const normalized: NormalizedQuestionOption[] = [];

    for (const option of rawOptions) {
      const optionKey = option.optionKey.trim();
      const label = option.label.trim();
      const orderIndex = option.orderIndex;

      if (optionKey.length === 0 || optionKey.length > 64) {
        throw new InvalidQuestionVariantError(
          `Chaque clé d'option (${faithMode}) doit contenir entre 1 et 64 caractères.`,
          { faithMode, field: 'optionKey' },
        );
      }
      if (label.length === 0 || label.length > 160) {
        throw new InvalidQuestionVariantError(
          `Chaque libellé d'option (${faithMode}) doit contenir entre 1 et 160 caractères.`,
          { faithMode, field: 'label' },
        );
      }
      if (!Number.isInteger(orderIndex) || orderIndex < 1) {
        throw new InvalidQuestionVariantError(
          `L'ordre d'option (${faithMode}) doit être un entier supérieur ou égal à 1.`,
          { faithMode, field: 'orderIndex' },
        );
      }
      if (seenKeys.has(optionKey)) {
        throw new InvalidQuestionVariantError(
          `Clé d'option dupliquée (${optionKey}) dans la variante ${faithMode}.`,
          { faithMode, optionKey },
        );
      }
      if (seenOrderIndices.has(orderIndex)) {
        throw new InvalidQuestionVariantError(
          `Index d'ordre dupliqué (${orderIndex}) dans la variante ${faithMode}.`,
          { faithMode, orderIndex },
        );
      }

      seenKeys.add(optionKey);
      seenOrderIndices.add(orderIndex);
      normalized.push({ optionKey, label, orderIndex });
    }

    return normalized.sort((a, b) => a.orderIndex - b.orderIndex);
  }
}

function toVariantInput(variant: AdminQuestionVariantRecord | null): QuestionVariantInput | null {
  if (!variant) {
    return null;
  }
  return {
    promptText: variant.promptText,
    helperText: variant.helperText,
    options: variant.options.map((opt) => ({
      optionKey: opt.optionKey,
      label: opt.label,
      orderIndex: opt.orderIndex,
    })),
  };
}
