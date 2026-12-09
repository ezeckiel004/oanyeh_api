import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AdminTransactionContext,
  IAdminUnitOfWork,
} from '../../domain/ports/admin-unit-of-work.port';
import { PrismaAdminReportRepository } from './prisma-admin-report.repository';

export class PrismaAdminUnitOfWork implements IAdminUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async runInTransaction<T>(work: (ctx: AdminTransactionContext) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const ctx: AdminTransactionContext = {
        reports: new PrismaAdminReportRepository(tx),
      };
      return work(ctx);
    });
  }
}
