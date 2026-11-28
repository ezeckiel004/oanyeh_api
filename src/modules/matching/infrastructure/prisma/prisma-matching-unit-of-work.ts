import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  IMatchingUnitOfWork,
  MatchingTransactionContext,
} from '../../domain/ports/matching-unit-of-work.port';
import { PrismaMatchDecisionRepository } from './prisma-match-decision.repository';
import { PrismaMatchRepository } from './prisma-match.repository';
import { PrismaUserBlockRepository } from './prisma-user-block.repository';

export class PrismaMatchingUnitOfWork implements IMatchingUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async runInTransaction<T>(work: (ctx: MatchingTransactionContext) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const ctx: MatchingTransactionContext = {
        decisions: new PrismaMatchDecisionRepository(tx),
        matches: new PrismaMatchRepository(tx),
        blocks: new PrismaUserBlockRepository(tx),
      };
      return work(ctx);
    });
  }
}
