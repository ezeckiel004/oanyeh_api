import {
  AccountRole,
  AccountStatus,
  DecisionType,
  FaithPreference,
  Gender,
  JourneyStatus,
  MatchMode,
  MatchStatus,
  RelationshipMode,
  TierStatus,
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

export interface MockDailySuggestionRecord {
  id: string;
  userId: string;
  suggestedUserId: string;
  suggestionDateUtc: Date;
  rank: number;
  reasonTags: string[];
  createdAt: Date;
}

export interface MockMatchDecisionRecord {
  id: string;
  fromUserId: string;
  toUserId: string;
  decision: DecisionType;
  mode: MatchMode;
  decidedAt: Date;
}

export interface MockMatchRecord {
  id: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchMode;
  status: MatchStatus;
  matchedAt: Date;
  closedAt: Date | null;
  closedById: string | null;
}

export interface MockDuoJourneyRecord {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  mode: MatchMode;
  faithMode: FaithPreference;
  status: JourneyStatus;
  currentTierNumber: number;
  totalTiers: number;
  startedAt: Date;
  completedAt: Date | null;
  updatedAt: Date;
}

export interface MockJourneyTierProgressRecord {
  id: string;
  journeyId: string;
  tierNumber: number;
  status: TierStatus;
  questionsCount: number;
  unlockedAt: Date | null;
  completedAt: Date | null;
}

export interface MockJourneyAnswerRecord {
  id: string;
  journeyId: string;
  tierProgressId: string;
  authorUserId: string;
}

export interface MockConversationRecord {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  isReadOnly: boolean;
  lastMessageAt: Date | null;
  createdAt: Date;
}

export interface MockUserBlockRecord {
  id: string;
  blockerUserId: string;
  blockedUserId: string;
  createdAt: Date;
}

export class InMemoryMatchingPrismaMock {
  readonly users = new Map<string, MockUserRecord>();
  readonly profiles = new Map<string, MockUserProfileRecord>();
  readonly dailySuggestions: MockDailySuggestionRecord[] = [];
  readonly matchDecisions: MockMatchDecisionRecord[] = [];
  readonly matches = new Map<string, MockMatchRecord>();
  readonly duoJourneys = new Map<string, MockDuoJourneyRecord>();
  readonly tierProgresses = new Map<string, MockJourneyTierProgressRecord>();
  readonly journeyAnswers: MockJourneyAnswerRecord[] = [];
  readonly conversations = new Map<string, MockConversationRecord>();
  readonly userBlocks: MockUserBlockRecord[] = [];
  readonly queryRawCalls: Array<{ sql: string; values: unknown[] }> = [];
  private readonly rowLocks = new Map<string, Promise<void>>();

  reset(): void {
    this.users.clear();
    this.profiles.clear();
    this.dailySuggestions.length = 0;
    this.matchDecisions.length = 0;
    this.matches.clear();
    this.duoJourneys.clear();
    this.tierProgresses.clear();
    this.journeyAnswers.length = 0;
    this.conversations.clear();
    this.userBlocks.length = 0;
    this.queryRawCalls.length = 0;
    this.rowLocks.clear();
  }

  seedUserAndProfile(
    user: Partial<MockUserRecord> & { id: string },
    profile?: Partial<MockUserProfileRecord>,
  ): void {
    const now = new Date('2026-11-28T10:00:00.000Z');
    this.users.set(user.id, {
      id: user.id,
      email: user.email ?? `user-${user.id.slice(0, 8)}@oanyeh.local`,
      birthDate: user.birthDate ?? new Date('1996-05-15T00:00:00.000Z'),
      role: user.role ?? AccountRole.USER,
      status: user.status ?? AccountStatus.ACTIVE,
    });

    if (profile !== undefined) {
      this.profiles.set(user.id, {
        userId: user.id,
        displayName: profile.displayName ?? `User ${user.id.slice(0, 4)}`,
        bio: profile.bio ?? 'Bio test',
        city: profile.city ?? 'Paris',
        countryCode: profile.countryCode ?? 'FR',
        latitude: profile.latitude ?? null,
        longitude: profile.longitude ?? null,
        searchRadiusKm: profile.searchRadiusKm ?? null,
        avatarUrl: profile.avatarUrl ?? null,
        gender: profile.gender ?? Gender.WOMAN,
        seekingGenders: profile.seekingGenders ?? [],
        relationshipMode: profile.relationshipMode ?? RelationshipMode.BOTH,
        faithPreference: profile.faithPreference ?? FaithPreference.WITHOUT_FAITH,
        intentions: profile.intentions ?? ['SERIOUS_RELATIONSHIP'],
        values: profile.values ?? ['HONESTY', 'KINDNESS'],
        ageRangeMin: profile.ageRangeMin ?? 18,
        ageRangeMax: profile.ageRangeMax ?? 99,
        isDiscoverable: profile.isDiscoverable ?? true,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async onModuleInit(): Promise<void> {}

  async onModuleDestroy(): Promise<void> {}

  async $queryRaw(_strings: TemplateStringsArray, ..._values: unknown[]): Promise<unknown[]> {
    return [];
  }

  private async acquireRowLock(key: string): Promise<() => void> {
    const previous = this.rowLocks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    this.rowLocks.set(key, chained);
    await previous;
    return release;
  }

  async $transaction<T>(work: (tx: this) => Promise<T>): Promise<T> {
    const heldReleases: Array<() => void> = [];
    const txProxy = Object.create(this) as this;
    txProxy.$queryRaw = async (strings: TemplateStringsArray, ...values: unknown[]) => {
      this.queryRawCalls.push({ sql: strings.join('?'), values });
      const keys = values
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim().toLowerCase())
        .sort();
      for (const key of Array.from(new Set(keys))) {
        const release = await this.acquireRowLock(key);
        heldReleases.push(release);
      }
      return [];
    };

    try {
      return await work(txProxy);
    } finally {
      for (let i = heldReleases.length - 1; i >= 0; i -= 1) {
        heldReleases[i]();
      }
    }
  }

  readonly user = {
    findUnique: async (args: {
      where: { id: string };
      select?: { id?: boolean; status?: boolean };
    }) => {
      const found = this.users.get(args.where.id);
      if (!found) return null;
      return { id: found.id, status: found.status };
    },
  };

  readonly userProfile = {
    findUnique: async (args: { where: { userId: string } }) => {
      const profile = this.profiles.get(args.where.userId);
      if (!profile) return null;
      const user = this.users.get(args.where.userId)!;
      return {
        ...profile,
        seekingGenders: [...profile.seekingGenders],
        intentions: [...profile.intentions],
        values: [...profile.values],
        user: { birthDate: user.birthDate, status: user.status },
      };
    },
    findMany: async (args: {
      where: {
        userId?: { in?: string[]; notIn?: string[] };
        isDiscoverable?: boolean;
        displayName?: { contains: string; mode?: string };
        countryCode?: string;
        relationshipMode?: { in?: RelationshipMode[] };
        user?: { status: AccountStatus };
      };
      orderBy?: { displayName?: 'asc' | 'desc' };
      take?: number;
    }) => {
      const needle = args.where.displayName?.contains?.toLowerCase();
      const filtered = Array.from(this.profiles.values()).filter((p) => {
        if (
          args.where.isDiscoverable !== undefined &&
          p.isDiscoverable !== args.where.isDiscoverable
        ) {
          return false;
        }
        if (needle && !p.displayName.toLowerCase().includes(needle)) {
          return false;
        }
        if (
          args.where.countryCode &&
          p.countryCode.toUpperCase() !== args.where.countryCode.toUpperCase()
        ) {
          return false;
        }
        if (
          args.where.relationshipMode?.in &&
          !args.where.relationshipMode.in.includes(p.relationshipMode)
        ) {
          return false;
        }
        if (args.where.userId?.in && !args.where.userId.in.includes(p.userId)) {
          return false;
        }
        if (args.where.userId?.notIn && args.where.userId.notIn.includes(p.userId)) {
          return false;
        }
        const user = this.users.get(p.userId);
        if (!user) return false;
        if (args.where.user?.status && user.status !== args.where.user.status) {
          return false;
        }
        return true;
      });

      if (args.orderBy?.displayName) {
        const factor = args.orderBy.displayName === 'desc' ? -1 : 1;
        filtered.sort((a, b) => a.displayName.localeCompare(b.displayName) * factor);
      }

      const sliced = args.take ? filtered.slice(0, args.take) : filtered;
      return sliced.map((p) => {
        const user = this.users.get(p.userId)!;
        return {
          ...p,
          seekingGenders: [...p.seekingGenders],
          intentions: [...p.intentions],
          values: [...p.values],
          user: { birthDate: user.birthDate, status: user.status },
        };
      });
    },
  };

  readonly dailySuggestion = {
    findMany: async (args: {
      where: { userId: string; suggestionDateUtc: Date };
      orderBy?: { rank: 'asc' | 'desc' };
    }) => {
      const targetTime = args.where.suggestionDateUtc.getTime();
      const rows = this.dailySuggestions.filter(
        (s) => s.userId === args.where.userId && s.suggestionDateUtc.getTime() === targetTime,
      );
      if (args.orderBy?.rank === 'asc') {
        rows.sort((a, b) => a.rank - b.rank);
      }
      return rows.map((r) => ({ ...r, reasonTags: [...r.reasonTags] }));
    },
    findUnique: async (args: {
      where: {
        userId_suggestionDateUtc_suggestedUserId: {
          userId: string;
          suggestionDateUtc: Date;
          suggestedUserId: string;
        };
      };
    }) => {
      const k = args.where.userId_suggestionDateUtc_suggestedUserId;
      const found = this.dailySuggestions.find(
        (s) =>
          s.userId === k.userId &&
          s.suggestedUserId === k.suggestedUserId &&
          s.suggestionDateUtc.getTime() === k.suggestionDateUtc.getTime(),
      );
      return found ? { id: found.id } : null;
    },
    createMany: async (args: { data: MockDailySuggestionRecord[]; skipDuplicates?: boolean }) => {
      let count = 0;
      for (const item of args.data) {
        const exists = this.dailySuggestions.some(
          (s) =>
            s.userId === item.userId &&
            s.suggestedUserId === item.suggestedUserId &&
            s.suggestionDateUtc.getTime() === item.suggestionDateUtc.getTime(),
        );
        if (exists) {
          if (args.skipDuplicates) continue;
          throw new Error('Duplicate daily suggestion');
        }
        this.dailySuggestions.push({ ...item, reasonTags: [...item.reasonTags] });
        count += 1;
      }
      return { count };
    },
  };

  readonly matchDecision = {
    findUnique: async (args: {
      where: { fromUserId_toUserId: { fromUserId: string; toUserId: string } };
    }) => {
      const k = args.where.fromUserId_toUserId;
      const found = this.matchDecisions.find(
        (d) => d.fromUserId === k.fromUserId && d.toUserId === k.toUserId,
      );
      return found ? { ...found } : null;
    },
    findMany: async (args: {
      where?: {
        fromUserId?: string;
        toUserId?: string;
        decision?: DecisionType;
      };
      orderBy?: { decidedAt?: 'asc' | 'desc' };
      select?: { toUserId?: boolean };
    }) => {
      const filtered = this.matchDecisions.filter((d) => {
        if (args.where?.fromUserId && d.fromUserId !== args.where.fromUserId) {
          return false;
        }
        if (args.where?.toUserId && d.toUserId !== args.where.toUserId) {
          return false;
        }
        if (args.where?.decision && d.decision !== args.where.decision) {
          return false;
        }
        return true;
      });

      if (args.orderBy?.decidedAt) {
        const factor = args.orderBy.decidedAt === 'desc' ? -1 : 1;
        filtered.sort((a, b) => (a.decidedAt.getTime() - b.decidedAt.getTime()) * factor);
      }

      if (args.select?.toUserId) {
        return filtered.map((d) => ({ toUserId: d.toUserId }));
      }
      return filtered.map((d) => ({ ...d }));
    },
    count: async (args: { where: { fromUserId: string; decidedAt: { gte: Date; lt: Date } } }) => {
      return this.matchDecisions.filter(
        (d) =>
          d.fromUserId === args.where.fromUserId &&
          d.decidedAt.getTime() >= args.where.decidedAt.gte.getTime() &&
          d.decidedAt.getTime() < args.where.decidedAt.lt.getTime(),
      ).length;
    },
    create: async (args: { data: MockMatchDecisionRecord }) => {
      const created = { ...args.data };
      this.matchDecisions.push(created);
      return { ...created };
    },
  };

  readonly match = {
    findUnique: async (args: {
      where: { id?: string; userLowId_userHighId?: { userLowId: string; userHighId: string } };
    }) => {
      if (args.where.id) {
        const m = this.matches.get(args.where.id);
        return m ? { ...m } : null;
      }
      if (args.where.userLowId_userHighId) {
        const k = args.where.userLowId_userHighId;
        for (const m of this.matches.values()) {
          if (m.userLowId === k.userLowId && m.userHighId === k.userHighId) {
            return { ...m };
          }
        }
      }
      return null;
    },
    count: async (args: {
      where: {
        status?: MatchStatus;
        OR?: Array<{ userLowId?: string; userHighId?: string }>;
      };
    }) => {
      return this.filterMatches(args.where).length;
    },
    findMany: async (args: {
      where: {
        userLowId?: string;
        userHighId?: string;
        status?: MatchStatus;
        OR?: Array<{ userLowId?: string; userHighId?: string }>;
      };
      skip?: number;
      take?: number;
      include?: unknown;
    }) => {
      const filtered = this.filterMatches(args.where).sort(
        (a, b) => b.matchedAt.getTime() - a.matchedAt.getTime() || b.id.localeCompare(a.id),
      );
      const sliced =
        args.skip !== undefined && args.take !== undefined
          ? filtered.slice(args.skip, args.skip + args.take)
          : filtered;

      if (!args.include) {
        return sliced.map((m) => ({ ...m }));
      }

      const includeRecord = args.include as {
        journey?: {
          select?: {
            tiers?: {
              select?: {
                answers?: { where?: { authorUserId?: string } };
              };
            };
          };
        };
      };
      const callerUserId =
        includeRecord?.journey?.select?.tiers?.select?.answers?.where?.authorUserId;

      return sliced.map((m) => {
        const journey = Array.from(this.duoJourneys.values()).find((j) => j.matchId === m.id);
        const conv = Array.from(this.conversations.values()).find((c) => c.matchId === m.id);
        const uLow = this.users.get(m.userLowId)!;
        const pLow = this.profiles.get(m.userLowId) ?? null;
        const uHigh = this.users.get(m.userHighId)!;
        const pHigh = this.profiles.get(m.userHighId) ?? null;

        const tiers = journey
          ? Array.from(this.tierProgresses.values())
              .filter((t) => t.journeyId === journey.id)
              .map((t) => ({
                ...t,
                answers: this.journeyAnswers
                  .filter(
                    (a) =>
                      a.tierProgressId === t.id &&
                      (!callerUserId || a.authorUserId === callerUserId),
                  )
                  .map((a) => ({ id: a.id })),
              }))
          : [];

        return {
          ...m,
          journey: journey
            ? {
                id: journey.id,
                status: journey.status,
                currentTierNumber: journey.currentTierNumber,
                tiers,
              }
            : null,
          conversation: conv ? { id: conv.id } : null,
          userLow: {
            id: uLow.id,
            birthDate: uLow.birthDate,
            status: uLow.status,
            profile: pLow ? { ...pLow } : null,
          },
          userHigh: {
            id: uHigh.id,
            birthDate: uHigh.birthDate,
            status: uHigh.status,
            profile: pHigh ? { ...pHigh } : null,
          },
        };
      });
    },
    create: async (args: {
      data: {
        id: string;
        userLowId: string;
        userHighId: string;
        effectiveMode: MatchMode;
        status: MatchStatus;
        matchedAt: Date;
      };
    }) => {
      const record: MockMatchRecord = {
        ...args.data,
        closedAt: null,
        closedById: null,
      };
      this.matches.set(record.id, record);
      return { ...record };
    },
    update: async (args: { where: { id: string }; data: Partial<MockMatchRecord> }) => {
      const existing = this.matches.get(args.where.id);
      if (!existing) throw new Error('Match not found');
      const updated = { ...existing, ...args.data };
      this.matches.set(updated.id, updated);
      return { ...updated };
    },
    updateMany: async (args: {
      where: { id: string | { in: string[] }; status?: MatchStatus };
      data: Partial<MockMatchRecord>;
    }) => {
      let count = 0;
      const targetIds = typeof args.where.id === 'string' ? [args.where.id] : args.where.id.in;
      for (const [id, m] of this.matches.entries()) {
        if (!targetIds.includes(id)) continue;
        if (args.where.status && m.status !== args.where.status) continue;
        this.matches.set(id, { ...m, ...args.data });
        count += 1;
      }
      return { count };
    },
  };

  readonly duoJourney = {
    findUnique: async (args: { where: { matchId: string } }) => {
      for (const j of this.duoJourneys.values()) {
        if (j.matchId === args.where.matchId) return { ...j };
      }
      return null;
    },
    findMany: async (args: {
      where: {
        OR: Array<{ participantAId?: string; participantBId?: string }>;
        status?: { in: JourneyStatus[] };
      };
    }) => {
      return Array.from(this.duoJourneys.values())
        .filter((j) => {
          if (args.where.status && !args.where.status.in.includes(j.status)) return false;
          return args.where.OR.some(
            (cond) =>
              (!cond.participantAId || j.participantAId === cond.participantAId) &&
              (!cond.participantBId || j.participantBId === cond.participantBId),
          );
        })
        .map((j) => ({ id: j.id }));
    },
    update: async (args: { where: { id: string }; data: Partial<MockDuoJourneyRecord> }) => {
      const existing = this.duoJourneys.get(args.where.id);
      if (!existing) throw new Error('Journey not found');
      const updated = { ...existing, ...args.data, updatedAt: new Date() };
      this.duoJourneys.set(updated.id, updated);
      return { ...updated };
    },
    updateMany: async (args: {
      where: { id: string | { in: string[] }; status?: { in: JourneyStatus[] } };
      data: Partial<MockDuoJourneyRecord>;
    }) => {
      let count = 0;
      const targetIds = typeof args.where.id === 'string' ? [args.where.id] : args.where.id.in;
      for (const [id, j] of this.duoJourneys.entries()) {
        if (!targetIds.includes(id)) continue;
        if (args.where.status && !args.where.status.in.includes(j.status)) continue;
        this.duoJourneys.set(id, { ...j, ...args.data, updatedAt: new Date() });
        count += 1;
      }
      return { count };
    },
  };

  readonly conversation = {
    findUnique: async (args: { where: { matchId: string } }) => {
      for (const c of this.conversations.values()) {
        if (c.matchId === args.where.matchId) return { ...c };
      }
      return null;
    },
    findMany: async (args: {
      where: {
        OR: Array<{ participantAId?: string; participantBId?: string }>;
        isReadOnly?: boolean;
      };
    }) => {
      return Array.from(this.conversations.values())
        .filter((c) => {
          if (args.where.isReadOnly !== undefined && c.isReadOnly !== args.where.isReadOnly) {
            return false;
          }
          return args.where.OR.some(
            (cond) =>
              (!cond.participantAId || c.participantAId === cond.participantAId) &&
              (!cond.participantBId || c.participantBId === cond.participantBId),
          );
        })
        .map((c) => ({ id: c.id }));
    },
    create: async (args: {
      data: {
        id: string;
        matchId: string;
        participantAId: string;
        participantBId: string;
        isReadOnly: boolean;
        createdAt: Date;
      };
    }) => {
      const created: MockConversationRecord = {
        ...args.data,
        lastMessageAt: null,
      };
      this.conversations.set(created.id, created);
      return { ...created };
    },
    update: async (args: { where: { id: string }; data: Partial<MockConversationRecord> }) => {
      const existing = this.conversations.get(args.where.id);
      if (!existing) throw new Error('Conversation not found');
      const updated = { ...existing, ...args.data };
      this.conversations.set(updated.id, updated);
      return { ...updated };
    },
    updateMany: async (args: {
      where: { id: string | { in: string[] }; isReadOnly?: boolean };
      data: Partial<MockConversationRecord>;
    }) => {
      let count = 0;
      const targetIds = typeof args.where.id === 'string' ? [args.where.id] : args.where.id.in;
      for (const [id, c] of this.conversations.entries()) {
        if (!targetIds.includes(id)) continue;
        if (args.where.isReadOnly !== undefined && c.isReadOnly !== args.where.isReadOnly) continue;
        this.conversations.set(id, { ...c, ...args.data });
        count += 1;
      }
      return { count };
    },
  };

  readonly userBlock = {
    findFirst: async (args: {
      where: { OR: Array<{ blockerUserId: string; blockedUserId: string }> };
    }) => {
      const found = this.userBlocks.find((b) =>
        args.where.OR.some(
          (cond) =>
            b.blockerUserId === cond.blockerUserId && b.blockedUserId === cond.blockedUserId,
        ),
      );
      return found ? { id: found.id } : null;
    },
    findMany: async (args: {
      where: {
        blockerUserId?: string;
        OR?: Array<{ blockerUserId?: string; blockedUserId?: string }>;
      };
      include?: unknown;
    }) => {
      const filtered = this.userBlocks.filter((b) => {
        if (args.where.blockerUserId && b.blockerUserId !== args.where.blockerUserId) {
          return false;
        }
        if (args.where.OR) {
          return args.where.OR.some(
            (cond) =>
              (cond.blockerUserId && b.blockerUserId === cond.blockerUserId) ||
              (cond.blockedUserId && b.blockedUserId === cond.blockedUserId),
          );
        }
        return true;
      });
      filtered.sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id),
      );

      if (!args.include) {
        return filtered.map((b) => ({ ...b }));
      }

      return filtered.map((b) => {
        const profile = this.profiles.get(b.blockedUserId);
        return {
          ...b,
          blocked: {
            profile: profile ? { displayName: profile.displayName } : null,
          },
        };
      });
    },
    findUnique: async (args: {
      where: { blockerUserId_blockedUserId: { blockerUserId: string; blockedUserId: string } };
    }) => {
      const k = args.where.blockerUserId_blockedUserId;
      const found = this.userBlocks.find(
        (b) => b.blockerUserId === k.blockerUserId && b.blockedUserId === k.blockedUserId,
      );
      return found ? { ...found } : null;
    },
    create: async (args: { data: MockUserBlockRecord }) => {
      const created = { ...args.data };
      this.userBlocks.push(created);
      return { ...created };
    },
    deleteMany: async (args: { where: { blockerUserId: string; blockedUserId: string } }) => {
      const before = this.userBlocks.length;
      for (let i = this.userBlocks.length - 1; i >= 0; i -= 1) {
        if (
          this.userBlocks[i].blockerUserId === args.where.blockerUserId &&
          this.userBlocks[i].blockedUserId === args.where.blockedUserId
        ) {
          this.userBlocks.splice(i, 1);
        }
      }
      return { count: before - this.userBlocks.length };
    },
  };

  private filterMatches(where: {
    userLowId?: string;
    userHighId?: string;
    status?: MatchStatus;
    OR?: Array<{ userLowId?: string; userHighId?: string }>;
  }): MockMatchRecord[] {
    return Array.from(this.matches.values()).filter((m) => {
      if (where.status && m.status !== where.status) return false;
      if (where.userLowId && m.userLowId !== where.userLowId) return false;
      if (where.userHighId && m.userHighId !== where.userHighId) return false;
      if (where.OR) {
        const matchOr = where.OR.some(
          (cond) =>
            (cond.userLowId && m.userLowId === cond.userLowId) ||
            (cond.userHighId && m.userHighId === cond.userHighId),
        );
        if (!matchOr) return false;
      }
      return true;
    });
  }
}
