import { UserConsent as PrismaUserConsent } from '@prisma/client';
import { ProfileConsent } from '../../domain/entities/profile-consent.entity';
import { ConsentType } from '../../domain/entities/profile-types';
import {
  CreateProfileConsentInput,
  IProfileConsentRepository,
} from '../../domain/ports/profile-consent.repository.port';
import { ProfilesPrismaClientLike } from './prisma-profile-user.reader';

export class PrismaProfileConsentRepository implements IProfileConsentRepository {
  constructor(private readonly prisma: ProfilesPrismaClientLike) {}

  async findAllByUserId(userId: string): Promise<ProfileConsent[]> {
    const records = await this.prisma.userConsent.findMany({
      where: { userId },
      orderBy: [{ grantedAt: 'asc' }],
    });
    return records.map((record) => this.toDomain(record));
  }

  async findActiveByUserId(userId: string): Promise<ProfileConsent[]> {
    const records = await this.prisma.userConsent.findMany({
      where: {
        userId,
        revokedAt: null,
      },
    });
    return records.map((record) => this.toDomain(record));
  }

  async findByUserIdAndType(userId: string, consentType: ConsentType): Promise<ProfileConsent[]> {
    const records = await this.prisma.userConsent.findMany({
      where: {
        userId,
        consentType,
      },
      orderBy: [{ grantedAt: 'desc' }],
    });
    return records.map((record) => this.toDomain(record));
  }

  async revokeActiveByType(
    userId: string,
    consentType: ConsentType,
    revokedAt: Date,
  ): Promise<number> {
    const result = await this.prisma.userConsent.updateMany({
      where: {
        userId,
        consentType,
        revokedAt: null,
      },
      data: {
        revokedAt,
      },
    });
    return result.count;
  }

  async create(input: CreateProfileConsentInput): Promise<ProfileConsent> {
    const record = await this.prisma.userConsent.create({
      data: {
        id: input.id,
        userId: input.userId,
        consentType: input.consentType,
        policyVersion: input.policyVersion,
        grantedAt: input.grantedAt,
        revokedAt: input.revokedAt,
      },
    });
    return this.toDomain(record);
  }

  private toDomain(record: PrismaUserConsent): ProfileConsent {
    return ProfileConsent.create({
      id: record.id,
      userId: record.userId,
      consentType: record.consentType,
      policyVersion: record.policyVersion,
      grantedAt: record.grantedAt,
      revokedAt: record.revokedAt,
    });
  }
}
