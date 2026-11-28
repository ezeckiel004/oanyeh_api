import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  IMatchingUnitOfWork,
  MatchingTransactionContext,
} from '../../domain/ports/matching-unit-of-work.port';
import { CanonicalUserPair } from '../../domain/value-objects/canonical-user-pair.vo';
import { PrismaMatchDecisionRepository } from './prisma-match-decision.repository';
import { PrismaMatchRepository } from './prisma-match.repository';
import { PrismaUserBlockRepository } from './prisma-user-block.repository';

export class PrismaMatchingUnitOfWork implements IMatchingUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async runInTransaction<T>(work: (ctx: MatchingTransactionContext) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const ctx: MatchingTransactionContext = {
        lockUserPair: async (userLowId: string, userHighId: string) => {
          const pair = CanonicalUserPair.create(userLowId, userHighId);
          await tx.$queryRaw`SELECT user_id FROM user_profiles WHERE user_id IN (${pair.userLowId}::uuid, ${pair.userHighId}::uuid) ORDER BY user_id FOR UPDATE`;
        },
        decisions: new PrismaMatchDecisionRepository(tx),
        matches: new PrismaMatchRepository(tx),
        blocks: new PrismaUserBlockRepository(tx),
      };
      return work(ctx);
    });
  }
}
