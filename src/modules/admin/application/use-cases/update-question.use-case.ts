import {
  AdminQuestionVariantRecord,
  QuestionVariantInput,
} from '../../domain/entities/admin.types';
import { QuestionNotFoundError } from '../../domain/errors/admin.errors';
import { QuestionDualVariantPolicy } from '../../domain/policies/question-dual-variant.policy';
import {
  IAdminQuestionRepository,
  UpdateQuestionData,
} from '../../domain/ports/admin-question.repository.port';
import { AdminQuestionViewOutput, UpdateQuestionInput } from '../dtos/admin.dtos';
import { AdminMapper } from '../mappers/admin.mapper';

export class UpdateQuestionUseCase {
  constructor(private readonly questionRepository: IAdminQuestionRepository) {}

  async execute(input: UpdateQuestionInput): Promise<AdminQuestionViewOutput> {
    const questionId = QuestionDualVariantPolicy.normalizeUuid(input.questionId);
    const existing = await this.questionRepository.findById(questionId);
    if (!existing) {
      throw new QuestionNotFoundError(questionId);
    }

    if (input.tierNumber !== undefined) {
      QuestionDualVariantPolicy.assertValidTierNumber(input.tierNumber);
    }

    const effectiveQuestionType = input.questionType ?? existing.questionType;
    const touchesVariantsOrType =
      input.withFaith !== undefined ||
      input.withoutFaith !== undefined ||
      input.questionType !== undefined ||
      existing.status === 'PUBLISHED';

    const updateData: UpdateQuestionData = {
      tierNumber: input.tierNumber,
      category: input.category,
      questionType: input.questionType,
    };

    if (touchesVariantsOrType) {
      const effectiveWithFaith = input.withFaith ?? toVariantInput(existing.withFaith);
      const effectiveWithoutFaith = input.withoutFaith ?? toVariantInput(existing.withoutFaith);

      const validated = QuestionDualVariantPolicy.validateDualVariants(
        effectiveQuestionType,
        effectiveWithFaith,
        effectiveWithoutFaith,
      );

      if (input.withFaith !== undefined || input.questionType !== undefined) {
        updateData.withFaith = validated.withFaith;
      }
      if (input.withoutFaith !== undefined || input.questionType !== undefined) {
        updateData.withoutFaith = validated.withoutFaith;
      }
    }

    const updated = await this.questionRepository.update(questionId, updateData);
    return AdminMapper.toQuestionView(updated);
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
