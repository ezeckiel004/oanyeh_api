import {
  buildPagePaginationMeta,
  normalizePagePagination,
} from '../../../../shared/domain/pagination';
import { IAdminReportRepository } from '../../domain/ports/admin-report.repository.port';
import { AdminReportListOutput, ListReportsInput } from '../dtos/admin.dtos';
import { AdminMapper } from '../mappers/admin.mapper';

export class ListReportsUseCase {
  constructor(private readonly reportRepository: IAdminReportRepository) {}

  async execute(input: ListReportsInput): Promise<AdminReportListOutput> {
    const { page, limit } = normalizePagePagination(input.page, input.limit);
    const { items, total } = await this.reportRepository.list({
      page,
      limit,
      status: input.status,
    });

    return {
      items: items.map((item) => AdminMapper.toReportSummary(item)),
      pagination: buildPagePaginationMeta(page, limit, total),
    };
  }
}
