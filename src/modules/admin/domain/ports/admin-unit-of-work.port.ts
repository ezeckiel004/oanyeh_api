import { IAdminReportRepository } from './admin-report.repository.port';

export interface AdminTransactionContext {
  reports: IAdminReportRepository;
}

export interface IAdminUnitOfWork {
  runInTransaction<T>(work: (ctx: AdminTransactionContext) => Promise<T>): Promise<T>;
}
