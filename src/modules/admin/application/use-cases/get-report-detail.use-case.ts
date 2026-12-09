import { ReportNotFoundError } from '../../domain/errors/admin.errors';
import { QuestionDualVariantPolicy } from '../../domain/policies/question-dual-variant.policy';
import { IAdminReportRepository } from '../../domain/ports/admin-report.repository.port';
import { AdminReportDetailOutput, GetReportDetailInput } from '../dtos/admin.dtos';
import { AdminMapper } from '../mappers/admin.mapper';

export class GetReportDetailUseCase {
  constructor(private readonly reportRepository: IAdminReportRepository) {}

  async execute(input: GetReportDetailInput): Promise<AdminReportDetailOutput> {
    const reportId = QuestionDualVariantPolicy.normalizeUuid(input.reportId);
    const detail = await this.reportRepository.findDetailById(reportId);
    if (!detail) {
      throw new ReportNotFoundError(reportId);
    }

    return AdminMapper.toReportDetail(detail);
  }
}
