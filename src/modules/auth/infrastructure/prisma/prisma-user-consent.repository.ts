import { UserConsent as PrismaUserConsent } from '@prisma/client';
import { UserConsent } from '../../domain/entities/user-consent.entity';
import {
  CreateUserConsentInput,
  IUserConsentRepository,
} from '../../domain/ports/user-consent.repository.port';
import { PrismaClientLike } from './prisma-user-account.repository';

export class PrismaUserConsentRepository implements IUserConsentRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async createMany(inputs: readonly CreateUserConsentInput[]): Promise<UserConsent[]> {
    const created: PrismaUserConsent[] = [];
    for (const input of inputs) {
      const record = await this.prisma.userConsent.create({
        data: {
          id: input.id,
          userId: input.userId,
          consentType: input.consentType,
          policyVersion: input.policyVersion,
          grantedAt: input.grantedAt,
        },
      });
      created.push(record);
    }
    return created.map((record) =>
      UserConsent.create({
        id: record.id,
        userId: record.userId,
        consentType: record.consentType,
        policyVersion: record.policyVersion,
        grantedAt: record.grantedAt,
        revokedAt: record.revokedAt,
      }),
    );
  }
}
