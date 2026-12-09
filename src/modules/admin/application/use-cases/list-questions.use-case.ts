import {
  buildPagePaginationMeta,
  normalizePagePagination,
} from '../../../../shared/domain/pagination';
import { QuestionDualVariantPolicy } from '../../domain/policies/question-dual-variant.policy';
import { IAdminQuestionRepository } from '../../domain/ports/admin-question.repository.port';
import { AdminQuestionListOutput, ListQuestionsInput } from '../dtos/admin.dtos';
import { AdminMapper } from '../mappers/admin.mapper';

export class ListQuestionsUseCase {
  constructor(private readonly questionRepository: IAdminQuestionRepository) {}

  async execute(input: ListQuestionsInput): Promise<AdminQuestionListOutput> {
    if (input.tierNumber !== undefined) {
      QuestionDualVariantPolicy.assertValidTierNumber(input.tierNumber);
    }

    const { page, limit } = normalizePagePagination(input.page, input.limit);
    const { items, total } = await this.questionRepository.list({
      page,
      limit,
      tierNumber: input.tierNumber,
      status: input.status,
    });

    return {
      items: items.map((item) => AdminMapper.toQuestionView(item)),
      pagination: buildPagePaginationMeta(page, limit, total),
    };
  }
}
