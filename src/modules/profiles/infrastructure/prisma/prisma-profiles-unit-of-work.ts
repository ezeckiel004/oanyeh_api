import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  IProfilesUnitOfWork,
  ProfilesTransactionContext,
} from '../../domain/ports/profiles-unit-of-work.port';
import { PrismaProfileConsentRepository } from './prisma-profile-consent.repository';
import { PrismaUserProfileRepository } from './prisma-user-profile.repository';

export class PrismaProfilesUnitOfWork implements IProfilesUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async runInTransaction<T>(work: (ctx: ProfilesTransactionContext) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const ctx: ProfilesTransactionContext = {
        profiles: new PrismaUserProfileRepository(tx),
        consents: new PrismaProfileConsentRepository(tx),
      };
      return work(ctx);
    });
  }
}
