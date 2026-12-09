import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { QuestionCodeAlreadyExistsError } from '../../domain/errors/admin.errors';
import { QuestionDualVariantPolicy } from '../../domain/policies/question-dual-variant.policy';
import { IAdminQuestionRepository } from '../../domain/ports/admin-question.repository.port';
import { AdminQuestionViewOutput, CreateQuestionInput } from '../dtos/admin.dtos';
import { AdminMapper } from '../mappers/admin.mapper';

export class CreateQuestionUseCase {
  constructor(
    private readonly questionRepository: IAdminQuestionRepository,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: CreateQuestionInput): Promise<AdminQuestionViewOutput> {
    const code = QuestionDualVariantPolicy.normalizeCode(input.code);
    QuestionDualVariantPolicy.assertValidTierNumber(input.tierNumber);
    const { withFaith, withoutFaith } = QuestionDualVariantPolicy.validateDualVariants(
      input.questionType,
      input.withFaith,
      input.withoutFaith,
    );

    const existing = await this.questionRepository.findByCode(code);
    if (existing) {
      throw new QuestionCodeAlreadyExistsError(code);
    }

    const questionId = QuestionDualVariantPolicy.normalizeUuid(this.idGenerator.nextUuid());
    const created = await this.questionRepository.create({
      id: questionId,
      code,
      tierNumber: input.tierNumber,
      category: input.category,
      questionType: input.questionType,
      withFaith,
      withoutFaith,
    });

    return AdminMapper.toQuestionView(created);
  }
}
