import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { AuthTransactionContext, IAuthUnitOfWork } from '../../domain/ports/auth-unit-of-work.port';
import { PrismaRefreshSessionRepository } from './prisma-refresh-session.repository';
import { PrismaUserAccountRepository } from './prisma-user-account.repository';
import { PrismaUserConsentRepository } from './prisma-user-consent.repository';
import { PrismaVerificationCodeRepository } from './prisma-verification-code.repository';

export class PrismaAuthUnitOfWork implements IAuthUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async runInTransaction<T>(work: (ctx: AuthTransactionContext) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const ctx: AuthTransactionContext = {
        users: new PrismaUserAccountRepository(tx),
        refreshSessions: new PrismaRefreshSessionRepository(tx),
        verificationCodes: new PrismaVerificationCodeRepository(tx),
        consents: new PrismaUserConsentRepository(tx),
      };
      return work(ctx);
    });
  }
}
