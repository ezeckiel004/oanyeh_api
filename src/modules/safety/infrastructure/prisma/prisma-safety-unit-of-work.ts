import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  ISafetyUnitOfWork,
  SafetyTransactionContext,
} from '../../domain/ports/safety-unit-of-work.port';
import { PrismaSafetyAccountRepository } from './prisma-safety-account.repository';
import { PrismaSafetyReportRepository } from './prisma-safety-report.repository';

export class PrismaSafetyUnitOfWork implements ISafetyUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async runInTransaction<T>(work: (ctx: SafetyTransactionContext) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const ctx: SafetyTransactionContext = {
        reports: new PrismaSafetyReportRepository(tx),
        accounts: new PrismaSafetyAccountRepository(tx),
      };
      return work(ctx);
    });
  }
}
