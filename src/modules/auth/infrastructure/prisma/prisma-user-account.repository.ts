import { Prisma, User } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { UserAccount } from '../../domain/entities/user-account.entity';
import {
  CreateUserAccountInput,
  IUserAccountRepository,
} from '../../domain/ports/user-account.repository.port';
import { BirthDate } from '../../domain/value-objects/birth-date.vo';
import { Email } from '../../domain/value-objects/email.vo';
import { PhoneNumber } from '../../domain/value-objects/phone-number.vo';

export type PrismaClientLike = PrismaService | Prisma.TransactionClient;

type UserWithProfileRef = User & { profile?: { userId: string } | null };

export class PrismaUserAccountRepository implements IUserAccountRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findByEmail(email: string): Promise<UserAccount | null> {
    const record = await this.prisma.user.findUnique({
      where: { email },
      include: { profile: { select: { userId: true } } },
    });
    return record ? this.toDomain(record) : null;
  }

  async findByPhoneE164(phoneE164: string): Promise<UserAccount | null> {
    const record = await this.prisma.user.findUnique({
      where: { phoneE164 },
      include: { profile: { select: { userId: true } } },
    });
    return record ? this.toDomain(record) : null;
  }

  async findById(id: string): Promise<UserAccount | null> {
    const record = await this.prisma.user.findUnique({
      where: { id },
      include: { profile: { select: { userId: true } } },
    });
    return record ? this.toDomain(record) : null;
  }

  async create(input: CreateUserAccountInput): Promise<UserAccount> {
    const record = await this.prisma.user.create({
      data: {
        id: input.id,
        email: input.email,
        phoneE164: input.phoneE164,
        passwordHash: input.passwordHash,
        birthDate: input.birthDate,
        role: 'USER',
        status: 'PENDING_VERIFICATION',
        createdAt: input.createdAt,
      },
      include: { profile: { select: { userId: true } } },
    });
    return this.toDomain(record);
  }

  async markEmailVerifiedAndActive(userId: string, verifiedAt: Date): Promise<UserAccount> {
    const record = await this.prisma.user.update({
      where: { id: userId },
      data: {
        emailVerifiedAt: verifiedAt,
        status: 'ACTIVE',
      },
      include: { profile: { select: { userId: true } } },
    });
    return this.toDomain(record);
  }

  private toDomain(record: UserWithProfileRef): UserAccount {
    return UserAccount.create({
      id: record.id,
      email: Email.create(record.email),
      phoneE164: record.phoneE164 ? PhoneNumber.create(record.phoneE164) : null,
      passwordHash: record.passwordHash,
      birthDate: BirthDate.fromDate(record.birthDate),
      role: record.role,
      status: record.status,
      emailVerifiedAt: record.emailVerifiedAt,
      phoneVerifiedAt: record.phoneVerifiedAt,
      hasCompletedProfile: record.profile !== null && record.profile !== undefined,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }
}
