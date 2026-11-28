import { ISafetyAccountRepository } from './safety-account.repository.port';
import { ISafetyReportRepository } from './safety-report.repository.port';

export interface SafetyTransactionContext {
  reports: ISafetyReportRepository;
  accounts: ISafetyAccountRepository;
}

export interface ISafetyUnitOfWork {
  runInTransaction<T>(work: (ctx: SafetyTransactionContext) => Promise<T>): Promise<T>;
}
