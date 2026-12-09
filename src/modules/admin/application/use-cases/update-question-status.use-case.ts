import { QuestionNotFoundError } from '../../domain/errors/admin.errors';
import { QuestionDualVariantPolicy } from '../../domain/policies/question-dual-variant.policy';
import { IAdminQuestionRepository } from '../../domain/ports/admin-question.repository.port';
import { AdminQuestionViewOutput, UpdateQuestionStatusInput } from '../dtos/admin.dtos';
import { AdminMapper } from '../mappers/admin.mapper';

export class UpdateQuestionStatusUseCase {
  constructor(private readonly questionRepository: IAdminQuestionRepository) {}

  async execute(input: UpdateQuestionStatusInput): Promise<AdminQuestionViewOutput> {
    const questionId = QuestionDualVariantPolicy.normalizeUuid(input.questionId);
    const existing = await this.questionRepository.findById(questionId);
    if (!existing) {
      throw new QuestionNotFoundError(questionId);
    }

    if (input.status === 'PUBLISHED') {
      QuestionDualVariantPolicy.assertCanPublish(existing);
    }

    const updated = await this.questionRepository.updateStatus(questionId, input.status);
    return AdminMapper.toQuestionView(updated);
  }
}
