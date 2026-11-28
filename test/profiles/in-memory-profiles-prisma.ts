import {
  AccountRole,
  AccountStatus,
  ConsentType,
  FaithPreference,
  Gender,
  RelationshipMode,
} from '@prisma/client';

export interface MockUserRecord {
  id: string;
  email: string;
  birthDate: Date;
  role: AccountRole;
  status: AccountStatus;
}

export interface MockUserProfileRecord {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  searchRadiusKm: number | null;
  avatarUrl: string | null;
  gender: Gender;
  seekingGenders: Gender[];
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
  ageRangeMin: number;
  ageRangeMax: number;
  isDiscoverable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export class InMemoryProfilesPrismaMock {
  readonly users = new Map<string, MockUserRecord>();
  readonly profiles = new Map<string, MockUserProfileRecord>();
  readonly consents: MockConsentRecord[] = [];

  reset(): void {
    this.users.clear();
    this.profiles.clear();
    this.consents.length = 0;
  }

  seedUser(user: MockUserRecord): void {
    this.users.set(user.id, { ...user });
  }

  seedConsent(consent: MockConsentRecord): void {
    this.consents.push({ ...consent });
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
      where: { id?: string };
      select?: { id?: boolean; birthDate?: boolean; status?: boolean };
    }): Promise<Partial<MockUserRecord> | null> => {
      if (!args.where.id) return null;
      const found = this.users.get(args.where.id);
      if (!found) return null;
      return { ...found };
    },
  };

  readonly userProfile = {
    findUnique: async (args: {
      where: { userId: string };
    }): Promise<MockUserProfileRecord | null> => {
      const found = this.profiles.get(args.where.userId);
      return found ? { ...found, seekingGenders: [...found.seekingGenders] } : null;
    },
    upsert: async (args: {
      where: { userId: string };
      create: Omit<MockUserProfileRecord, 'createdAt' | 'updatedAt'>;
      update: Omit<MockUserProfileRecord, 'userId' | 'createdAt' | 'updatedAt'>;
    }): Promise<MockUserProfileRecord> => {
      const existing = this.profiles.get(args.where.userId);
      const now = new Date();
      const saved: MockUserProfileRecord = existing
        ? {
            ...existing,
            ...args.update,
            seekingGenders: [...args.update.seekingGenders],
            intentions: [...args.update.intentions],
            values: [...args.update.values],
            updatedAt: now,
          }
        : {
            ...args.create,
            seekingGenders: [...args.create.seekingGenders],
            intentions: [...args.create.intentions],
            values: [...args.create.values],
            createdAt: now,
            updatedAt: now,
          };
      this.profiles.set(args.where.userId, saved);
      return { ...saved };
    },
    updateMany: async (args: {
      where: { userId: string; faithPreference?: FaithPreference; isDiscoverable?: boolean };
      data: { faithPreference?: FaithPreference; isDiscoverable?: boolean };
    }): Promise<{ count: number }> => {
      const existing = this.profiles.get(args.where.userId);
      if (!existing) return { count: 0 };
      if (
        args.where.faithPreference !== undefined &&
        existing.faithPreference !== args.where.faithPreference
      ) {
        return { count: 0 };
      }
      if (
        args.where.isDiscoverable !== undefined &&
        existing.isDiscoverable !== args.where.isDiscoverable
      ) {
        return { count: 0 };
      }

      const updated: MockUserProfileRecord = {
        ...existing,
        faithPreference: args.data.faithPreference ?? existing.faithPreference,
        isDiscoverable: args.data.isDiscoverable ?? existing.isDiscoverable,
        updatedAt: new Date(),
      };
      this.profiles.set(args.where.userId, updated);
      return { count: 1 };
    },
  };

  readonly userConsent = {
    findMany: async (args: {
      where: { userId: string; revokedAt?: null; consentType?: ConsentType };
      orderBy?: Array<{ grantedAt: 'asc' | 'desc' }>;
    }): Promise<MockConsentRecord[]> => {
      let filtered = this.consents.filter((c) => c.userId === args.where.userId);
      if (args.where.revokedAt === null) {
        filtered = filtered.filter((c) => c.revokedAt === null);
      }
      if (args.where.consentType !== undefined) {
        filtered = filtered.filter((c) => c.consentType === args.where.consentType);
      }
      if (args.orderBy?.[0]?.grantedAt === 'asc') {
        filtered.sort((a, b) => a.grantedAt.getTime() - b.grantedAt.getTime());
      } else if (args.orderBy?.[0]?.grantedAt === 'desc') {
        filtered.sort((a, b) => b.grantedAt.getTime() - a.grantedAt.getTime());
      }
      return filtered.map((c) => ({ ...c }));
    },
    updateMany: async (args: {
      where: { userId: string; consentType: ConsentType; revokedAt: null };
      data: { revokedAt: Date };
    }): Promise<{ count: number }> => {
      let count = 0;
      for (let i = 0; i < this.consents.length; i += 1) {
        const current = this.consents[i];
        if (
          current.userId === args.where.userId &&
          current.consentType === args.where.consentType &&
          current.revokedAt === null
        ) {
          this.consents[i] = { ...current, revokedAt: args.data.revokedAt };
          count += 1;
        }
      }
      return { count };
    },
    create: async (args: { data: MockConsentRecord }): Promise<MockConsentRecord> => {
      const record: MockConsentRecord = { ...args.data };
      this.consents.push(record);
      return { ...record };
    },
  };
}
