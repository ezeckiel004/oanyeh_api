import { AccountRole, AccountStatus, ConsentType, VerificationChannel } from '@prisma/client';

interface UserRecord {
  id: string;
  email: string;
  phoneE164: string | null;
  passwordHash: string;
  birthDate: Date;
  role: AccountRole;
  status: AccountStatus;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  suspendedUntil: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  profile: { userId: string } | null;
}

interface ConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

interface VerificationCodeRecord {
  id: string;
  userId: string;
  channel: VerificationChannel;
  target: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenFamilyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
  createdAt: Date;
}

export class InMemoryAuthPrismaMock {
  readonly users = new Map<string, UserRecord>();
  readonly consents: ConsentRecord[] = [];
  readonly verificationCodes = new Map<string, VerificationCodeRecord>();
  readonly refreshTokens = new Map<string, RefreshTokenRecord>();

  reset(): void {
    this.users.clear();
    this.consents.length = 0;
    this.verificationCodes.clear();
    this.refreshTokens.clear();
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async onModuleInit(): Promise<void> {}

  async onModuleDestroy(): Promise<void> {}

  async $transaction<T>(work: (tx: this) => Promise<T>): Promise<T> {
    return work(this);
  }

  readonly user = {
    findUnique: async (args: {
      where: { id?: string; email?: string; phoneE164?: string };
    }): Promise<UserRecord | null> => {
      for (const record of this.users.values()) {
        if (args.where.id && record.id === args.where.id) return { ...record };
        if (args.where.email && record.email === args.where.email) return { ...record };
        if (args.where.phoneE164 && record.phoneE164 === args.where.phoneE164) return { ...record };
      }
      return null;
    },
    create: async (args: {
      data: {
        id: string;
        email: string;
        phoneE164: string | null;
        passwordHash: string;
        birthDate: Date;
        role: AccountRole;
        status: AccountStatus;
        createdAt: Date;
      };
    }): Promise<UserRecord> => {
      const record: UserRecord = {
        id: args.data.id,
        email: args.data.email,
        phoneE164: args.data.phoneE164,
        passwordHash: args.data.passwordHash,
        birthDate: args.data.birthDate,
        role: args.data.role,
        status: args.data.status,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        suspendedUntil: null,
        deletedAt: null,
        createdAt: args.data.createdAt,
        updatedAt: args.data.createdAt,
        profile: null,
      };
      this.users.set(record.id, record);
      return { ...record };
    },
    update: async (args: {
      where: { id: string };
      data: { emailVerifiedAt?: Date; status?: AccountStatus };
    }): Promise<UserRecord> => {
      const existing = this.users.get(args.where.id);
      if (!existing) {
        throw new Error(`User ${args.where.id} not found`);
      }
      const updated: UserRecord = {
        ...existing,
        emailVerifiedAt: args.data.emailVerifiedAt ?? existing.emailVerifiedAt,
        status: args.data.status ?? existing.status,
        updatedAt: new Date(),
      };
      this.users.set(updated.id, updated);
      return { ...updated };
    },
  };

  readonly userConsent = {
    create: async (args: {
      data: {
        id: string;
        userId: string;
        consentType: ConsentType;
        policyVersion: string;
        grantedAt: Date;
      };
    }): Promise<ConsentRecord> => {
      const record: ConsentRecord = {
        id: args.data.id,
        userId: args.data.userId,
        consentType: args.data.consentType,
        policyVersion: args.data.policyVersion,
        grantedAt: args.data.grantedAt,
        revokedAt: null,
      };
      this.consents.push(record);
      return { ...record };
    },
  };

  readonly verificationCode = {
    findFirst: async (args: {
      where: { userId: string; channel: VerificationChannel; consumedAt: null };
    }): Promise<VerificationCodeRecord | null> => {
      const matches = Array.from(this.verificationCodes.values())
        .filter(
          (c) =>
            c.userId === args.where.userId &&
            c.channel === args.where.channel &&
            c.consumedAt === null,
        )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return matches[0] ? { ...matches[0] } : null;
    },
    count: async (args: {
      where: {
        userId: string;
        channel: VerificationChannel;
        createdAt: { gte: Date };
      };
    }): Promise<number> => {
      return Array.from(this.verificationCodes.values()).filter(
        (c) =>
          c.userId === args.where.userId &&
          c.channel === args.where.channel &&
          c.createdAt.getTime() >= args.where.createdAt.gte.getTime(),
      ).length;
    },
    create: async (args: {
      data: {
        id: string;
        userId: string;
        channel: VerificationChannel;
        target: string;
        codeHash: string;
        expiresAt: Date;
        createdAt: Date;
      };
    }): Promise<VerificationCodeRecord> => {
      const record: VerificationCodeRecord = {
        id: args.data.id,
        userId: args.data.userId,
        channel: args.data.channel,
        target: args.data.target,
        codeHash: args.data.codeHash,
        attempts: 0,
        expiresAt: args.data.expiresAt,
        consumedAt: null,
        createdAt: args.data.createdAt,
      };
      this.verificationCodes.set(record.id, record);
      return { ...record };
    },
    update: async (args: {
      where: { id: string };
      data: { attempts?: { increment: number }; consumedAt?: Date };
    }): Promise<VerificationCodeRecord> => {
      const existing = this.verificationCodes.get(args.where.id);
      if (!existing) {
        throw new Error(`VerificationCode ${args.where.id} not found`);
      }
      const updated: VerificationCodeRecord = {
        ...existing,
        attempts: args.data.attempts
          ? existing.attempts + args.data.attempts.increment
          : existing.attempts,
        consumedAt: args.data.consumedAt ?? existing.consumedAt,
      };
      this.verificationCodes.set(updated.id, updated);
      return { ...updated };
    },
    updateMany: async (args: {
      where: { userId: string; channel: VerificationChannel; consumedAt: null };
      data: { consumedAt: Date };
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const [id, record] of this.verificationCodes.entries()) {
        if (
          record.userId === args.where.userId &&
          record.channel === args.where.channel &&
          record.consumedAt === null
        ) {
          this.verificationCodes.set(id, { ...record, consumedAt: args.data.consumedAt });
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly refreshToken = {
    findUnique: async (args: {
      where: { tokenHash: string };
    }): Promise<RefreshTokenRecord | null> => {
      for (const record of this.refreshTokens.values()) {
        if (record.tokenHash === args.where.tokenHash) {
          return { ...record };
        }
      }
      return null;
    },
    create: async (args: {
      data: {
        id: string;
        userId: string;
        tokenFamilyId: string;
        tokenHash: string;
        expiresAt: Date;
        createdAt: Date;
      };
    }): Promise<RefreshTokenRecord> => {
      const record: RefreshTokenRecord = {
        id: args.data.id,
        userId: args.data.userId,
        tokenFamilyId: args.data.tokenFamilyId,
        tokenHash: args.data.tokenHash,
        expiresAt: args.data.expiresAt,
        revokedAt: null,
        replacedById: null,
        createdAt: args.data.createdAt,
      };
      this.refreshTokens.set(record.id, record);
      return { ...record };
    },
    updateMany: async (args: {
      where: {
        id?: string;
        tokenFamilyId?: string;
        userId?: string;
        revokedAt?: null;
        replacedById?: null;
      };
      data: { revokedAt?: Date; replacedById?: string };
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const [id, record] of this.refreshTokens.entries()) {
        if (args.where.id !== undefined && record.id !== args.where.id) continue;
        if (
          args.where.tokenFamilyId !== undefined &&
          record.tokenFamilyId !== args.where.tokenFamilyId
        ) {
          continue;
        }
        if (args.where.userId !== undefined && record.userId !== args.where.userId) continue;
        if (args.where.revokedAt === null && record.revokedAt !== null) continue;
        if (args.where.replacedById === null && record.replacedById !== null) continue;

        this.refreshTokens.set(id, {
          ...record,
          revokedAt: args.data.revokedAt ?? record.revokedAt,
          replacedById: args.data.replacedById ?? record.replacedById,
        });
        count += 1;
      }
      return { count };
    },
  };
}
