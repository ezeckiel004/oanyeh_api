import {
  AccountRole,
  AccountStatus,
  ConsentType,
  DecisionType,
  FaithPreference,
  Gender,
  JourneyStatus,
  MatchMode,
  MatchStatus,
  ModerationAction,
  Prisma,
  QuestionCategory,
  QuestionStatus,
  QuestionType,
  RelationshipMode,
  ReportContextType,
  ReportReason,
  ReportStatus,
  SummarySource,
  SummaryStatus,
  TierStatus,
  VerificationChannel,
} from '@prisma/client';

export interface E2eUserRecord {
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
}

export interface E2eUserProfileRecord {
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

export interface E2eConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export interface E2eVerificationCodeRecord {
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

export interface E2eRefreshTokenRecord {
  id: string;
  userId: string;
  tokenFamilyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
  createdAt: Date;
}

export interface E2eDailySuggestionRecord {
  id: string;
  userId: string;
  suggestedUserId: string;
  suggestionDateUtc: Date;
  rank: number;
  reasonTags: string[];
  createdAt: Date;
}

export interface E2eMatchDecisionRecord {
  id: string;
  fromUserId: string;
  toUserId: string;
  decision: DecisionType;
  mode: MatchMode;
  decidedAt: Date;
}

export interface E2eUserBlockRecord {
  id: string;
  blockerUserId: string;
  blockedUserId: string;
  createdAt: Date;
}

export interface E2eMatchRecord {
  id: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchMode;
  status: MatchStatus;
  matchedAt: Date;
  closedAt: Date | null;
  closedById: string | null;
}

export interface E2eQuestionOptionRecord {
  id: string;
  variantId: string;
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface E2eQuestionVariantRecord {
  id: string;
  questionId: string;
  faithMode: FaithPreference;
  promptText: string;
  helperText: string | null;
  options: E2eQuestionOptionRecord[];
}

export interface E2eQuestionRecord {
  id: string;
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  status: QuestionStatus;
  isAiGenerated?: boolean;
  duoJourneyId?: string | null;
  createdAt: Date;
  updatedAt: Date;
  variants: E2eQuestionVariantRecord[];
}

export interface E2eDuoJourneyRecord {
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

export interface E2eJourneyTierProgressRecord {
  id: string;
  journeyId: string;
  tierNumber: number;
  status: TierStatus;
  questionsCount: number;
  isAiGenerated?: boolean;
  unlockedAt: Date | null;
  completedAt: Date | null;
}

export interface E2eJourneyQuestionRecord {
  id: string;
  tierProgressId: string;
  questionId: string;
  orderIndex: number;
}

export interface E2eJourneyAnswerRecord {
  id: string;
  journeyId: string;
  tierProgressId: string;
  journeyQuestionId: string;
  authorUserId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface E2eTierSummaryRecord {
  id: string;
  tierProgressId: string;
  journeyId: string;
  tierNumber: number;
  status: SummaryStatus;
  source: SummarySource;
  headline: string | null;
  summaryText: string | null;
  sharedPoints: string[];
  topicsToExplore: string[];
  suggestedIcebreakers: string[];
  convergencePercentage: number | null;
  failureReason: string | null;
  generatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface E2eConversationRecord {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  isReadOnly: boolean;
  aiCompanionEnabled?: boolean;
  lastAiMessageAt?: Date | null;
  lastMessageAt: Date | null;
  createdAt: Date;
}

export interface E2eMessageRecord {
  id: string;
  conversationId: string;
  senderId: string | null;
  senderType?: 'USER' | 'AI_COMPANION';
  replyToMessageId?: string | null;
  mediaType?: 'TEXT' | 'IMAGE' | 'AUDIO' | 'VIDEO';
  mediaKey?: string | null;
  mediaMimeType?: string | null;
  mediaSizeBytes?: number | null;
  mediaDurationMs?: number | null;
  body: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface E2eReportRecord {
  id: string;
  reporterId: string;
  reportedUserId: string;
  contextType: ReportContextType;
  contextId: string | null;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  moderationAction: ModerationAction | null;
  moderatorNote: string | null;
  reviewedById: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface E2eModerationLogRecord {
  id: string;
  reportId: string | null;
  actorId: string;
  targetUserId: string;
  action: ModerationAction;
  reasonCode: string;
  createdAt: Date;
}

/**
 * Unified in-memory PrismaService mock shared across all backend modules (B1..B9)
 * for cross-module end-to-end Supertest tests without PostgreSQL.
 */
export class InMemoryE2ePrismaMock {
  readonly users = new Map<string, E2eUserRecord>();
  readonly profiles = new Map<string, E2eUserProfileRecord>();
  readonly consents: E2eConsentRecord[] = [];
  readonly verificationCodes = new Map<string, E2eVerificationCodeRecord>();
  readonly refreshTokens = new Map<string, E2eRefreshTokenRecord>();
  readonly dailySuggestions: E2eDailySuggestionRecord[] = [];
  readonly matchDecisions: E2eMatchDecisionRecord[] = [];
  readonly userBlocks: E2eUserBlockRecord[] = [];
  readonly matches = new Map<string, E2eMatchRecord>();
  readonly questions = new Map<string, E2eQuestionRecord>();
  readonly duoJourneys = new Map<string, E2eDuoJourneyRecord>();
  readonly tierProgresses = new Map<string, E2eJourneyTierProgressRecord>();
  readonly journeyQuestions = new Map<string, E2eJourneyQuestionRecord>();
  readonly journeyAnswers: E2eJourneyAnswerRecord[] = [];
  readonly tierSummaries = new Map<string, E2eTierSummaryRecord>();
  readonly conversations = new Map<string, E2eConversationRecord>();
  readonly messages = new Map<string, E2eMessageRecord>();
  readonly reports = new Map<string, E2eReportRecord>();
  readonly moderationLogs: E2eModerationLogRecord[] = [];
  readonly devicePushTokens = new Map<
    string,
    {
      id: string;
      userId: string;
      token: string;
      platform: 'ANDROID' | 'IOS' | 'WEB';
      lastSeenAt: Date;
      createdAt: Date;
      updatedAt: Date;
    }
  >();

  private readonly rowLockTails = new Map<string, Promise<void>>();

  reset(): void {
    this.users.clear();
    this.profiles.clear();
    this.consents.length = 0;
    this.verificationCodes.clear();
    this.refreshTokens.clear();
    this.dailySuggestions.length = 0;
    this.matchDecisions.length = 0;
    this.userBlocks.length = 0;
    this.matches.clear();
    this.questions.clear();
    this.duoJourneys.clear();
    this.tierProgresses.clear();
    this.journeyQuestions.clear();
    this.journeyAnswers.length = 0;
    this.tierSummaries.clear();
    this.conversations.clear();
    this.messages.clear();
    this.reports.clear();
    this.moderationLogs.length = 0;
    this.devicePushTokens.clear();
    this.rowLockTails.clear();
  }

  seedPublishedQuestions(tiers: readonly number[] = [1, 2, 3, 4, 5], perTier = 10): void {
    const now = new Date('2026-11-28T00:00:00.000Z');
    for (const tier of tiers) {
      for (let i = 1; i <= perTier; i += 1) {
        const tierHex = String(tier).padStart(4, '0');
        const idxHex = String(i).padStart(12, '0');
        const questionId = `aaaaaaaa-${tierHex}-4000-8000-${idxHex}`;
        const withFaithId = `bbbbbbbb-${tierHex}-4000-8000-${idxHex}`;
        const withoutFaithId = `cccccccc-${tierHex}-4000-8000-${idxHex}`;
        const questionType: QuestionType =
          i === perTier ? 'OPEN_TEXT' : i === 1 ? 'SINGLE_CHOICE' : 'CHOICE_WITH_NOTE';
        const category: QuestionCategory =
          tier === 1 ? 'DAILY_LIFE' : tier === 2 ? 'COMMUNICATION' : 'VALUES';

        this.questions.set(questionId, {
          id: questionId,
          code: `T${tier}_Q${String(i).padStart(2, '0')}`,
          tierNumber: tier,
          category,
          questionType,
          status: 'PUBLISHED',
          isAiGenerated: false,
          duoJourneyId: null,
          createdAt: now,
          updatedAt: now,
          variants: [
            {
              id: withFaithId,
              questionId,
              faithMode: 'WITH_FAITH',
              promptText: `[FOI] Palier ${tier} Question ${i}`,
              helperText: `Aide foi ${tier}.${i}`,
              options:
                questionType === 'OPEN_TEXT'
                  ? []
                  : [
                      {
                        id: `opt-f-1-${tier}-${i}`,
                        variantId: withFaithId,
                        optionKey: 'OPTION_1',
                        label: `Écoute et dialogue (${tier}.${i})`,
                        orderIndex: 1,
                      },
                      {
                        id: `opt-f-2-${tier}-${i}`,
                        variantId: withFaithId,
                        optionKey: 'OPTION_2',
                        label: `Temps calme et réflexion (${tier}.${i})`,
                        orderIndex: 2,
                      },
                    ],
            },
            {
              id: withoutFaithId,
              questionId,
              faithMode: 'WITHOUT_FAITH',
              promptText: `[SANS_FOI] Palier ${tier} Question ${i}`,
              helperText: `Aide sans foi ${tier}.${i}`,
              options:
                questionType === 'OPEN_TEXT'
                  ? []
                  : [
                      {
                        id: `opt-s-1-${tier}-${i}`,
                        variantId: withoutFaithId,
                        optionKey: 'OPTION_1',
                        label: `Écoute et dialogue (${tier}.${i})`,
                        orderIndex: 1,
                      },
                      {
                        id: `opt-s-2-${tier}-${i}`,
                        variantId: withoutFaithId,
                        optionKey: 'OPTION_2',
                        label: `Temps calme et réflexion (${tier}.${i})`,
                        orderIndex: 2,
                      },
                    ],
            },
          ],
        });
      }
    }
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async onModuleInit(): Promise<void> {}

  async onModuleDestroy(): Promise<void> {}

  async $queryRaw(_strings: TemplateStringsArray, ..._values: unknown[]): Promise<unknown[]> {
    return [1];
  }

  private async acquireRowLock(lockKey: string): Promise<() => void> {
    const previousTail = this.rowLockTails.get(lockKey) ?? Promise.resolve();
    let releaseCurrent!: () => void;
    const currentLock = new Promise<void>((resolve) => {
      releaseCurrent = resolve;
    });
    const newTail = previousTail.then(() => currentLock);
    this.rowLockTails.set(lockKey, newTail);
    await previousTail;
    return () => {
      releaseCurrent();
      if (this.rowLockTails.get(lockKey) === newTail) {
        this.rowLockTails.delete(lockKey);
      }
    };
  }

  async $transaction<T>(fn: (tx: this) => Promise<T>, _options?: unknown): Promise<T> {
    const releases: Array<() => void> = [];
    const txProxy = new Proxy(this, {
      get: (target, prop, receiver) => {
        if (prop === '$queryRaw') {
          return async (strings: TemplateStringsArray, ...values: unknown[]) => {
            const sql = strings.join(' ');
            if (sql.includes('FOR UPDATE') && values.length > 0) {
              const lockKey = values
                .map((v) => String(v).trim().toLowerCase())
                .sort()
                .join(':');
              const release = await target.acquireRowLock(lockKey);
              releases.push(release);
            }
            return [];
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });

    try {
      return await fn(txProxy);
    } finally {
      for (const release of releases.reverse()) {
        release();
      }
    }
  }

  readonly user = {
    findUnique: async (args: {
      where: { id?: string; email?: string; phoneE164?: string };
      include?: { profile?: boolean | { select?: { userId?: boolean } } };
      select?: { id?: boolean; birthDate?: boolean; status?: boolean };
    }) => {
      let found: E2eUserRecord | null = null;
      for (const record of this.users.values()) {
        if (args.where.id && record.id === args.where.id) {
          found = record;
          break;
        }
        if (args.where.email && record.email === args.where.email) {
          found = record;
          break;
        }
        if (args.where.phoneE164 && record.phoneE164 === args.where.phoneE164) {
          found = record;
          break;
        }
      }
      if (!found) return null;

      if (args.select) {
        return {
          ...(args.select.id ? { id: found.id } : {}),
          ...(args.select.birthDate ? { birthDate: found.birthDate } : {}),
          ...(args.select.status ? { status: found.status } : {}),
        };
      }

      const profile = this.profiles.get(found.id) ?? null;
      return {
        ...found,
        profile: profile
          ? args.include?.profile &&
            typeof args.include.profile === 'object' &&
            args.include.profile.select?.userId
            ? { userId: profile.userId }
            : { ...profile }
          : null,
      };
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
    }) => {
      const record: E2eUserRecord = {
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
      };
      this.users.set(record.id, record);
      return { ...record, profile: null };
    },

    update: async (args: { where: { id: string }; data: Partial<E2eUserRecord> }) => {
      const existing = this.users.get(args.where.id);
      if (!existing) {
        throw new Error(`User ${args.where.id} not found`);
      }
      const updated: E2eUserRecord = {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      };
      this.users.set(updated.id, updated);
      const profile = this.profiles.get(updated.id) ?? null;
      return { ...updated, profile: profile ? { ...profile } : null };
    },

    findMany: async (args: {
      where?: {
        id?: { in?: string[] };
        status?: AccountStatus;
        deletedAt?: null;
      };
    }) => {
      return Array.from(this.users.values()).filter((u) => {
        if (args.where?.id?.in && !args.where.id.in.includes(u.id)) return false;
        if (args.where?.status && u.status !== args.where.status) return false;
        if (args.where?.deletedAt === null && u.deletedAt !== null) return false;
        return true;
      });
    },
  };

  readonly userProfile = {
    findUnique: async (args: { where: { userId: string }; include?: unknown }) => {
      const profile = this.profiles.get(args.where.userId);
      if (!profile) return null;
      const user = this.users.get(args.where.userId);
      const activeFaithConsents = this.consents
        .filter(
          (c) =>
            c.userId === profile.userId &&
            c.consentType === 'SENSITIVE_DATA_FAITH_AND_VALUES' &&
            c.revokedAt === null,
        )
        .slice(0, 1)
        .map((c) => ({ id: c.id }));

      return {
        ...profile,
        seekingGenders: [...profile.seekingGenders],
        intentions: [...profile.intentions],
        values: [...profile.values],
        user: user
          ? {
              birthDate: user.birthDate,
              status: user.status,
              consents: activeFaithConsents,
            }
          : undefined,
      };
    },

    findMany: async (args: {
      where: {
        userId?: { in?: string[]; notIn?: string[] };
        isDiscoverable?: boolean;
        displayName?: { contains: string; mode?: string };
        countryCode?: string;
        relationshipMode?: { in?: string[] };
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
          const activeFaithConsents = this.consents
            .filter(
              (c) =>
                c.userId === p.userId &&
                c.consentType === 'SENSITIVE_DATA_FAITH_AND_VALUES' &&
                c.revokedAt === null,
            )
            .slice(0, 1)
            .map((c) => ({ id: c.id }));

          return {
            ...p,
            seekingGenders: [...p.seekingGenders],
            intentions: [...p.intentions],
            values: [...p.values],
            user: {
              birthDate: user.birthDate,
              status: user.status,
              consents: activeFaithConsents,
            },
          };
        });
    },

    upsert: async (args: {
      where: { userId: string };
      create: Omit<E2eUserProfileRecord, 'createdAt' | 'updatedAt'>;
      update: Omit<E2eUserProfileRecord, 'userId' | 'createdAt' | 'updatedAt'>;
    }) => {
      const existing = this.profiles.get(args.where.userId);
      const now = new Date();
      const saved: E2eUserProfileRecord = existing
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
      data: Partial<E2eUserProfileRecord>;
    }) => {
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
      this.profiles.set(args.where.userId, {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      });
      return { count: 1 };
    },
  };

  readonly userConsent = {
    findMany: async (args: {
      where: {
        userId: string | { in: string[] };
        revokedAt?: null;
        consentType?: ConsentType;
      };
      orderBy?: Array<{ grantedAt: 'asc' | 'desc' }>;
    }) => {
      let filtered = this.consents.filter((c) => {
        if (typeof args.where.userId === 'string') {
          return c.userId === args.where.userId;
        }
        return args.where.userId.in.includes(c.userId);
      });
      if (args.where.revokedAt === null) {
        filtered = filtered.filter((c) => c.revokedAt === null);
      }
      if (args.where.consentType !== undefined) {
        filtered = filtered.filter((c) => c.consentType === args.where.consentType);
      }
      const orderDir = Array.isArray(args.orderBy) ? args.orderBy[0]?.grantedAt : undefined;
      if (orderDir === 'asc') {
        filtered.sort((a, b) => a.grantedAt.getTime() - b.grantedAt.getTime());
      } else if (orderDir === 'desc') {
        filtered.sort((a, b) => b.grantedAt.getTime() - a.grantedAt.getTime());
      }
      return filtered.map((c) => ({ ...c }));
    },

    updateMany: async (args: {
      where: { userId: string; consentType: ConsentType; revokedAt: null };
      data: { revokedAt: Date };
    }) => {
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

    create: async (args: {
      data: {
        id: string;
        userId: string;
        consentType: ConsentType;
        policyVersion: string;
        grantedAt: Date;
        revokedAt?: Date | null;
      };
    }) => {
      const record: E2eConsentRecord = {
        id: args.data.id,
        userId: args.data.userId,
        consentType: args.data.consentType,
        policyVersion: args.data.policyVersion,
        grantedAt: args.data.grantedAt,
        revokedAt: args.data.revokedAt ?? null,
      };
      this.consents.push(record);
      return { ...record };
    },

    deleteMany: async (args: { where: { userId: string } }) => {
      const before = this.consents.length;
      for (let i = this.consents.length - 1; i >= 0; i -= 1) {
        if (this.consents[i].userId === args.where.userId) {
          this.consents.splice(i, 1);
        }
      }
      return { count: before - this.consents.length };
    },
  };

  readonly verificationCode = {
    findFirst: async (args: {
      where: { userId: string; channel: VerificationChannel; consumedAt: null };
    }) => {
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
      where: { userId: string; channel: VerificationChannel; createdAt: { gte: Date } };
    }) => {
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
    }) => {
      const record: E2eVerificationCodeRecord = {
        ...args.data,
        attempts: 0,
        consumedAt: null,
      };
      this.verificationCodes.set(record.id, record);
      return { ...record };
    },

    update: async (args: {
      where: { id: string };
      data: { attempts?: { increment: number }; consumedAt?: Date };
    }) => {
      const existing = this.verificationCodes.get(args.where.id);
      if (!existing) throw new Error(`VerificationCode ${args.where.id} not found`);
      const updated: E2eVerificationCodeRecord = {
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
    }) => {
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

    deleteMany: async (args: { where: { userId: string } }) => {
      let count = 0;
      for (const [id, record] of this.verificationCodes.entries()) {
        if (record.userId === args.where.userId) {
          this.verificationCodes.delete(id);
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly refreshToken = {
    findUnique: async (args: { where: { tokenHash: string } }) => {
      for (const record of this.refreshTokens.values()) {
        if (record.tokenHash === args.where.tokenHash) return { ...record };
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
    }) => {
      const record: E2eRefreshTokenRecord = {
        ...args.data,
        revokedAt: null,
        replacedById: null,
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
    }) => {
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

    createMany: async (args: { data: E2eDailySuggestionRecord[]; skipDuplicates?: boolean }) => {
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

    deleteMany: async (args: {
      where: { OR: Array<{ userId?: string; suggestedUserId?: string }> };
    }) => {
      const before = this.dailySuggestions.length;
      for (let i = this.dailySuggestions.length - 1; i >= 0; i -= 1) {
        const s = this.dailySuggestions[i];
        const matches = args.where.OR.some(
          (cond) =>
            (cond.userId && s.userId === cond.userId) ||
            (cond.suggestedUserId && s.suggestedUserId === cond.suggestedUserId),
        );
        if (matches) this.dailySuggestions.splice(i, 1);
      }
      return { count: before - this.dailySuggestions.length };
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
        decision?: string;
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

    create: async (args: { data: E2eMatchDecisionRecord }) => {
      const created = { ...args.data };
      this.matchDecisions.push(created);
      return { ...created };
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
      if (!args.include) return filtered.map((b) => ({ ...b }));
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

    create: async (args: { data: E2eUserBlockRecord }) => {
      const created = { ...args.data };
      this.userBlocks.push(created);
      return { ...created };
    },

    upsert: async (args: {
      where: { blockerUserId_blockedUserId: { blockerUserId: string; blockedUserId: string } };
      create: { blockerUserId: string; blockedUserId: string; createdAt: Date };
    }) => {
      const k = args.where.blockerUserId_blockedUserId;
      const existing = this.userBlocks.find(
        (b) => b.blockerUserId === k.blockerUserId && b.blockedUserId === k.blockedUserId,
      );
      if (existing) return { ...existing };
      const created: E2eUserBlockRecord = {
        id: `block-${this.userBlocks.length + 1}`,
        blockerUserId: args.create.blockerUserId,
        blockedUserId: args.create.blockedUserId,
        createdAt: args.create.createdAt,
      };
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

  readonly match = {
    findUnique: async (args: {
      where: { id?: string; userLowId_userHighId?: { userLowId: string; userHighId: string } };
      include?: unknown;
    }) => {
      let m: E2eMatchRecord | undefined;
      if (args.where.id) {
        m = this.matches.get(args.where.id);
      } else if (args.where.userLowId_userHighId) {
        const k = args.where.userLowId_userHighId;
        m = Array.from(this.matches.values()).find(
          (row) => row.userLowId === k.userLowId && row.userHighId === k.userHighId,
        );
      }
      if (!m) return null;
      if (!args.include) return { ...m };

      const conv = Array.from(this.conversations.values()).find((c) => c.matchId === m!.id) ?? null;
      const journey =
        Array.from(this.duoJourneys.values()).find((j) => j.matchId === m!.id) ?? null;
      const userLow = this.users.get(m.userLowId);
      const userHigh = this.users.get(m.userHighId);
      return {
        ...m,
        conversation: conv ? { id: conv.id } : null,
        journey: journey ? { id: journey.id } : null,
        userLow: {
          id: m.userLowId,
          status: userLow?.status ?? AccountStatus.ACTIVE,
          profile: this.profiles.get(m.userLowId) ?? null,
        },
        userHigh: {
          id: m.userHighId,
          status: userHigh?.status ?? AccountStatus.ACTIVE,
          profile: this.profiles.get(m.userHighId) ?? null,
        },
      };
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

      if (!args.include) return sliced.map((m) => ({ ...m }));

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
      const record: E2eMatchRecord = {
        ...args.data,
        closedAt: null,
        closedById: null,
      };
      this.matches.set(record.id, record);
      return { ...record };
    },

    update: async (args: { where: { id: string }; data: Partial<E2eMatchRecord> }) => {
      const existing = this.matches.get(args.where.id);
      if (!existing) throw new Error('Match not found');
      const updated = { ...existing, ...args.data };
      this.matches.set(updated.id, updated);
      return { ...updated };
    },

    updateMany: async (args: {
      where: {
        id?: string | { in: string[] };
        OR?: Array<{ userLowId?: string; userHighId?: string }>;
        status?: MatchStatus;
      };
      data: Partial<E2eMatchRecord>;
    }) => {
      let count = 0;
      const targetIds =
        args.where.id === undefined
          ? null
          : typeof args.where.id === 'string'
            ? [args.where.id]
            : args.where.id.in;
      for (const [id, m] of this.matches.entries()) {
        if (targetIds !== null && !targetIds.includes(id)) continue;
        if (args.where.status && m.status !== args.where.status) continue;
        if (args.where.OR) {
          const matchesOr = args.where.OR.some(
            (cond) =>
              (cond.userLowId && m.userLowId === cond.userLowId) ||
              (cond.userHighId && m.userHighId === cond.userHighId),
          );
          if (!matchesOr) continue;
        }
        this.matches.set(id, { ...m, ...args.data });
        count += 1;
      }
      return { count };
    },
  };

  readonly question = {
    findMany: async (args: {
      where?: {
        status?: QuestionStatus;
        duoJourneyId?: string | null;
        tierNumber?: number | { in: number[] };
      };
      skip?: number;
      take?: number;
    }) => {
      const rows = Array.from(this.questions.values())
        .filter((q) => {
          if (args.where?.status && q.status !== args.where.status) return false;
          if (
            args.where?.duoJourneyId !== undefined &&
            (q.duoJourneyId ?? null) !== args.where.duoJourneyId
          ) {
            return false;
          }
          if (args.where?.tierNumber !== undefined) {
            if (typeof args.where.tierNumber === 'number') {
              if (q.tierNumber !== args.where.tierNumber) return false;
            } else if (!args.where.tierNumber.in.includes(q.tierNumber)) {
              return false;
            }
          }
          return true;
        })
        .sort((a, b) => a.tierNumber - b.tierNumber || a.code.localeCompare(b.code));
      const start = args.skip ?? 0;
      return args.take !== undefined ? rows.slice(start, start + args.take) : rows;
    },

    create: async (args: {
      data: {
        id: string;
        code: string;
        tierNumber: number;
        category: QuestionCategory;
        questionType: QuestionType;
        status: QuestionStatus;
        isAiGenerated?: boolean;
        duoJourneyId?: string | null;
        variants: {
          create: Array<{
            id: string;
            faithMode: FaithPreference;
            promptText: string;
            helperText: string | null;
            options: {
              create: Array<{
                id: string;
                optionKey: string;
                label: string;
                orderIndex: number;
              }>;
            };
          }>;
        };
      };
    }) => {
      const now = new Date();
      const record: E2eQuestionRecord = {
        id: args.data.id,
        code: args.data.code,
        tierNumber: args.data.tierNumber,
        category: args.data.category,
        questionType: args.data.questionType,
        status: args.data.status,
        isAiGenerated: args.data.isAiGenerated ?? false,
        duoJourneyId: args.data.duoJourneyId ?? null,
        createdAt: now,
        updatedAt: now,
        variants: args.data.variants.create.map((v) => ({
          id: v.id,
          questionId: args.data.id,
          faithMode: v.faithMode,
          promptText: v.promptText,
          helperText: v.helperText,
          options: v.options.create.map((o) => ({
            id: o.id,
            variantId: v.id,
            optionKey: o.optionKey,
            label: o.label,
            orderIndex: o.orderIndex,
          })),
        })),
      };
      this.questions.set(record.id, record);
      return { ...record };
    },
  };

  readonly journeyQuestion = {
    count: async (args: { where: { tierProgressId: string } }) => {
      return Array.from(this.journeyQuestions.values()).filter(
        (jq) => jq.tierProgressId === args.where.tierProgressId,
      ).length;
    },
    findMany: async (args: { where?: { tierProgress?: { journeyId?: string } } }) => {
      const journeyId = args.where?.tierProgress?.journeyId;
      return Array.from(this.journeyQuestions.values())
        .filter((jq) => {
          if (!journeyId) return true;
          const tier = this.tierProgresses.get(jq.tierProgressId);
          return tier?.journeyId === journeyId;
        })
        .map((jq) => ({
          ...jq,
          question: this.questions.get(jq.questionId)!,
        }));
    },
    create: async (args: {
      data: { id: string; tierProgressId: string; questionId: string; orderIndex: number };
    }) => {
      const created: E2eJourneyQuestionRecord = { ...args.data };
      this.journeyQuestions.set(created.id, created);
      return { ...created };
    },
  };

  readonly duoJourney = {
    findUnique: async (args: {
      where: { id?: string; matchId?: string };
      include?: { tiers?: { orderBy?: { tierNumber: 'asc' | 'desc' } } };
    }) => {
      let journey: E2eDuoJourneyRecord | undefined;
      if (args.where.id) {
        journey = this.duoJourneys.get(args.where.id);
      } else if (args.where.matchId) {
        journey = Array.from(this.duoJourneys.values()).find(
          (j) => j.matchId === args.where.matchId,
        );
      }
      if (!journey) return null;
      if (!args.include?.tiers) return { ...journey };
      const tiers = Array.from(this.tierProgresses.values())
        .filter((t) => t.journeyId === journey!.id)
        .sort((a, b) => a.tierNumber - b.tierNumber);
      return { ...journey, tiers };
    },

    count: async (args: {
      where: { OR: Array<{ participantAId?: string; participantBId?: string }> };
    }) => {
      return this.filterJourneys(args.where.OR).length;
    },

    findMany: async (args: {
      where: {
        OR: Array<{ participantAId?: string; participantBId?: string }>;
        status?: { in: JourneyStatus[] };
      };
      skip?: number;
      take?: number;
    }) => {
      const filtered = this.filterJourneys(args.where.OR)
        .filter((j) => (args.where.status ? args.where.status.in.includes(j.status) : true))
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
      const skip = args.skip ?? 0;
      const take = args.take ?? filtered.length;
      return filtered.slice(skip, skip + take).map((j) => ({ ...j }));
    },

    create: async (args: {
      data: {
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
        tiers: {
          create: Array<{
            id: string;
            tierNumber: number;
            status: TierStatus;
            questionsCount: number;
            unlockedAt: Date | null;
            completedAt: Date | null;
            questions: {
              create: Array<{ id: string; questionId: string; orderIndex: number }>;
            };
          }>;
        };
      };
    }) => {
      const journey: E2eDuoJourneyRecord = {
        id: args.data.id,
        matchId: args.data.matchId,
        participantAId: args.data.participantAId,
        participantBId: args.data.participantBId,
        mode: args.data.mode,
        faithMode: args.data.faithMode,
        status: args.data.status,
        currentTierNumber: args.data.currentTierNumber,
        totalTiers: args.data.totalTiers,
        startedAt: args.data.startedAt,
        completedAt: args.data.completedAt,
        updatedAt: args.data.startedAt,
      };
      this.duoJourneys.set(journey.id, journey);

      for (const tier of args.data.tiers.create) {
        const tierRecord: E2eJourneyTierProgressRecord = {
          id: tier.id,
          journeyId: journey.id,
          tierNumber: tier.tierNumber,
          status: tier.status,
          questionsCount: tier.questionsCount,
          unlockedAt: tier.unlockedAt,
          completedAt: tier.completedAt,
        };
        this.tierProgresses.set(tierRecord.id, tierRecord);
        for (const q of tier.questions.create) {
          this.journeyQuestions.set(q.id, {
            id: q.id,
            tierProgressId: tierRecord.id,
            questionId: q.questionId,
            orderIndex: q.orderIndex,
          });
        }
      }
      return { ...journey };
    },

    update: async (args: {
      where: { id: string };
      data: Partial<Pick<E2eDuoJourneyRecord, 'currentTierNumber' | 'status' | 'completedAt'>>;
    }) => {
      const existing = this.duoJourneys.get(args.where.id);
      if (!existing) throw new Error(`Journey ${args.where.id} not found`);
      const updated: E2eDuoJourneyRecord = {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      };
      this.duoJourneys.set(updated.id, updated);
      return { ...updated };
    },

    updateMany: async (args: {
      where: {
        id?: string | { in: string[] };
        OR?: Array<{ participantAId?: string; participantBId?: string }>;
        status?: { in: JourneyStatus[] };
      };
      data: Partial<E2eDuoJourneyRecord>;
    }) => {
      let count = 0;
      const targetIds =
        args.where.id === undefined
          ? null
          : typeof args.where.id === 'string'
            ? [args.where.id]
            : args.where.id.in;
      for (const [id, j] of this.duoJourneys.entries()) {
        if (targetIds !== null && !targetIds.includes(id)) continue;
        if (args.where.status && !args.where.status.in.includes(j.status)) continue;
        if (args.where.OR) {
          const orMatches = args.where.OR.some(
            (cond) =>
              (!cond.participantAId || j.participantAId === cond.participantAId) &&
              (!cond.participantBId || j.participantBId === cond.participantBId),
          );
          if (!orMatches) continue;
        }
        this.duoJourneys.set(id, { ...j, ...args.data, updatedAt: new Date() });
        count += 1;
      }
      return { count };
    },
  };

  readonly journeyTierProgress = {
    count: async (args: {
      where: { journeyId: string; status?: TierStatus; completedAt?: { gte: Date } };
    }) => {
      return Array.from(this.tierProgresses.values()).filter((t) => {
        if (t.journeyId !== args.where.journeyId) return false;
        if (args.where.status && t.status !== args.where.status) return false;
        if (args.where.completedAt?.gte) {
          if (!t.completedAt || t.completedAt.getTime() < args.where.completedAt.gte.getTime()) {
            return false;
          }
        }
        return true;
      }).length;
    },

    findMany: async (args: {
      where: { journeyId: string; status?: TierStatus; tierNumber?: { lt: number } };
    }) => {
      return Array.from(this.tierProgresses.values())
        .filter((t) => {
          if (t.journeyId !== args.where.journeyId) return false;
          if (args.where.status && t.status !== args.where.status) return false;
          if (args.where.tierNumber && t.tierNumber >= args.where.tierNumber.lt) return false;
          return true;
        })
        .sort((a, b) => a.tierNumber - b.tierNumber)
        .map((t) => ({
          ...t,
          summary: Array.from(this.tierSummaries.values()).find((s) => s.tierProgressId === t.id) ?? null,
          questions: Array.from(this.journeyQuestions.values())
            .filter((jq) => jq.tierProgressId === t.id)
            .sort((a, b) => a.orderIndex - b.orderIndex)
            .map((jq) => ({
              ...jq,
              question: this.questions.get(jq.questionId)!,
              answers: this.journeyAnswers.filter((a) => a.journeyQuestionId === jq.id),
            })),
        }));
    },

    findUnique: async (args: {
      where: { id?: string; journeyId_tierNumber?: { journeyId: string; tierNumber: number } };
      include?: unknown;
    }) => {
      let tier: E2eJourneyTierProgressRecord | undefined;
      if (args.where.id) {
        tier = this.tierProgresses.get(args.where.id);
      } else if (args.where.journeyId_tierNumber) {
        const { journeyId, tierNumber } = args.where.journeyId_tierNumber;
        tier = Array.from(this.tierProgresses.values()).find(
          (t) => t.journeyId === journeyId && t.tierNumber === tierNumber,
        );
      }
      if (!tier) return null;

      const summary =
        Array.from(this.tierSummaries.values()).find((s) => s.tierProgressId === tier!.id) ?? null;

      const questions = Array.from(this.journeyQuestions.values())
        .filter((jq) => jq.tierProgressId === tier!.id)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((jq) => ({
          ...jq,
          question: this.questions.get(jq.questionId)!,
        }));

      return {
        ...tier,
        _count: { questions: questions.length },
        summary,
        questions,
      };
    },

    update: async (args: {
      where: { id: string };
      data: Partial<
        Pick<
          E2eJourneyTierProgressRecord,
          'status' | 'completedAt' | 'unlockedAt' | 'questionsCount' | 'isAiGenerated'
        >
      >;
    }) => {
      const existing = this.tierProgresses.get(args.where.id);
      if (!existing) throw new Error(`TierProgress ${args.where.id} not found`);
      const updated: E2eJourneyTierProgressRecord = { ...existing, ...args.data };
      this.tierProgresses.set(updated.id, updated);
      return { ...updated };
    },

    updateMany: async (args: {
      where: { journeyId: string; tierNumber: number; status?: TierStatus };
      data: Partial<Pick<E2eJourneyTierProgressRecord, 'status' | 'unlockedAt'>>;
    }) => {
      let count = 0;
      for (const tier of this.tierProgresses.values()) {
        if (
          tier.journeyId === args.where.journeyId &&
          tier.tierNumber === args.where.tierNumber &&
          (!args.where.status || tier.status === args.where.status)
        ) {
          if (args.data.status !== undefined) tier.status = args.data.status;
          if (args.data.unlockedAt !== undefined) tier.unlockedAt = args.data.unlockedAt;
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly journeyAnswer = {
    findMany: async (args: {
      where: {
        journeyId?: string;
        tierProgressId?: string;
        authorUserId?: string | { not: string };
      };
      select?: Record<string, boolean>;
      include?: unknown;
      orderBy?: { submittedAt?: 'asc' | 'desc' };
    }) => {
      const filtered = this.journeyAnswers.filter((a) => {
        if (args.where.journeyId && a.journeyId !== args.where.journeyId) return false;
        if (args.where.tierProgressId && a.tierProgressId !== args.where.tierProgressId) {
          return false;
        }
        if (typeof args.where.authorUserId === 'string') {
          return a.authorUserId === args.where.authorUserId;
        }
        if (args.where.authorUserId && typeof args.where.authorUserId === 'object') {
          return a.authorUserId !== args.where.authorUserId.not;
        }
        return true;
      });

      if (args.orderBy?.submittedAt === 'asc') {
        filtered.sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
      } else if (args.orderBy?.submittedAt === 'desc') {
        filtered.sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
      }

      return filtered.map((a) => {
        if (args.select) {
          const projected: Record<string, unknown> = {};
          for (const [key, enabled] of Object.entries(args.select)) {
            if (enabled) {
              projected[key] = a[key as keyof E2eJourneyAnswerRecord];
            }
          }
          return projected;
        }

        if (args.include) {
          const journey = this.duoJourneys.get(a.journeyId)!;
          const tier = this.tierProgresses.get(a.tierProgressId)!;
          const jq = this.journeyQuestions.get(a.journeyQuestionId)!;
          const q = this.questions.get(jq.questionId)!;
          return {
            ...a,
            journey: { faithMode: journey.faithMode },
            tierProgress: { tierNumber: tier.tierNumber },
            journeyQuestion: {
              ...jq,
              question: q,
            },
          };
        }

        return { ...a };
      });
    },

    findUnique: async (args: { where: { id: string } }) => {
      const ans = this.journeyAnswers.find((a) => a.id === args.where.id);
      if (!ans) return null;
      const tier = this.tierProgresses.get(ans.tierProgressId);
      const journey = this.duoJourneys.get(ans.journeyId);
      if (!tier || !journey) return null;
      return {
        ...ans,
        tierProgress: { status: tier.status },
        journey: {
          participantAId: journey.participantAId,
          participantBId: journey.participantBId,
        },
      };
    },

    create: async (args: {
      data: {
        id: string;
        journeyId: string;
        tierProgressId: string;
        journeyQuestionId: string;
        authorUserId: string;
        selectedOptionKey: string | null;
        textResponse: string | null;
        submittedAt: Date;
      };
    }) => {
      const duplicate = this.journeyAnswers.find(
        (a) =>
          a.journeyQuestionId === args.data.journeyQuestionId &&
          a.authorUserId === args.data.authorUserId,
      );
      if (duplicate) {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '5.22.0',
        });
      }
      const created: E2eJourneyAnswerRecord = { ...args.data };
      this.journeyAnswers.push(created);
      return { ...created };
    },
  };

  readonly tierSummary = {
    create: async (args: {
      data: {
        id: string;
        tierProgressId: string;
        journeyId: string;
        tierNumber: number;
        status: SummaryStatus;
        source: SummarySource;
      };
    }) => {
      const now = new Date();
      const created: E2eTierSummaryRecord = {
        ...args.data,
        headline: null,
        summaryText: null,
        sharedPoints: [],
        topicsToExplore: [],
        suggestedIcebreakers: [],
        convergencePercentage: null,
        failureReason: null,
        generatedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.tierSummaries.set(created.id, created);
      return { ...created };
    },

    upsert: async (args: {
      where: { tierProgressId: string };
      create: {
        id: string;
        tierProgressId: string;
        journeyId: string;
        tierNumber: number;
        status: SummaryStatus;
        source: SummarySource;
        headline?: string | null;
        summaryText?: string | null;
        sharedPoints?: string[];
        topicsToExplore?: string[];
        suggestedIcebreakers?: string[];
        convergencePercentage?: number | null;
        failureReason?: string | null;
        generatedAt?: Date | null;
      };
      update: {
        status: SummaryStatus;
        source: SummarySource;
        headline?: string | null;
        summaryText?: string | null;
        sharedPoints?: string[];
        topicsToExplore?: string[];
        suggestedIcebreakers?: string[];
        convergencePercentage?: number | null;
        failureReason?: string | null;
        generatedAt?: Date | null;
      };
    }) => {
      const existing = Array.from(this.tierSummaries.values()).find(
        (s) => s.tierProgressId === args.where.tierProgressId,
      );
      const now = new Date();
      if (existing) {
        const updated: E2eTierSummaryRecord = {
          ...existing,
          status: args.update.status,
          source: args.update.source,
          headline: args.update.headline ?? existing.headline,
          summaryText: args.update.summaryText ?? existing.summaryText,
          sharedPoints: args.update.sharedPoints ?? existing.sharedPoints,
          topicsToExplore: args.update.topicsToExplore ?? existing.topicsToExplore,
          suggestedIcebreakers: args.update.suggestedIcebreakers ?? existing.suggestedIcebreakers,
          convergencePercentage:
            args.update.convergencePercentage === undefined
              ? existing.convergencePercentage
              : args.update.convergencePercentage,
          failureReason:
            args.update.failureReason === undefined
              ? existing.failureReason
              : args.update.failureReason,
          generatedAt:
            args.update.generatedAt === undefined ? existing.generatedAt : args.update.generatedAt,
          updatedAt: now,
        };
        this.tierSummaries.set(updated.id, updated);
        return { ...updated };
      }

      const created: E2eTierSummaryRecord = {
        id: args.create.id,
        tierProgressId: args.create.tierProgressId,
        journeyId: args.create.journeyId,
        tierNumber: args.create.tierNumber,
        status: args.create.status,
        source: args.create.source,
        headline: args.create.headline ?? null,
        summaryText: args.create.summaryText ?? null,
        sharedPoints: args.create.sharedPoints ?? [],
        topicsToExplore: args.create.topicsToExplore ?? [],
        suggestedIcebreakers: args.create.suggestedIcebreakers ?? [],
        convergencePercentage: args.create.convergencePercentage ?? null,
        failureReason: args.create.failureReason ?? null,
        generatedAt: args.create.generatedAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      this.tierSummaries.set(created.id, created);
      return { ...created };
    },
  };

  readonly conversation = {
    findUnique: async (args: { where: { id?: string; matchId?: string }; include?: unknown }) => {
      const conv = args.where.id
        ? this.conversations.get(args.where.id)
        : Array.from(this.conversations.values()).find((c) => c.matchId === args.where.matchId);
      if (!conv) return null;
      if (!args.include) return { ...conv };
      const match = this.matches.get(conv.matchId);
      const userA = this.users.get(conv.participantAId);
      const userB = this.users.get(conv.participantBId);
      const journey = Array.from(this.duoJourneys.values()).find((j) => j.matchId === conv.matchId) ?? null;
      const convMessages = Array.from(this.messages.values())
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => {
          const diff = b.createdAt.getTime() - a.createdAt.getTime();
          return diff !== 0 ? diff : b.id.localeCompare(a.id);
        });
      return {
        ...conv,
        aiCompanionEnabled: conv.aiCompanionEnabled ?? true,
        lastAiMessageAt: conv.lastAiMessageAt ?? null,
        match: {
          ...(match ?? { status: MatchStatus.ACTIVE, effectiveMode: MatchMode.DATING }),
          journey: journey
            ? {
                ...journey,
                tiers: Array.from(this.tierProgresses.values()).filter(
                  (t) => t.journeyId === journey.id && t.status === 'COMPLETED',
                ),
                summaries: Array.from(this.tierSummaries.values()).filter(
                  (s) => s.journeyId === journey.id && s.status === 'READY',
                ),
              }
            : null,
        },
        participantA: { status: userA?.status ?? AccountStatus.ACTIVE },
        participantB: { status: userB?.status ?? AccountStatus.ACTIVE },
        messages: convMessages.slice(0, 15).map((m) => ({
          ...m,
          senderType: m.senderType ?? (m.senderId ? 'USER' : 'AI_COMPANION'),
        })),
        _count: { messages: convMessages.length },
      };
    },

    count: async (args: { where: Record<string, unknown> }) => {
      return this.filterConversations(args.where).length;
    },

    findMany: async (args: {
      where: Record<string, unknown>;
      skip?: number;
      take?: number;
      include?: unknown;
    }) => {
      const filtered = this.filterConversations(args.where);
      filtered.sort((a, b) => {
        if (a.lastMessageAt && b.lastMessageAt) {
          const diff = b.lastMessageAt.getTime() - a.lastMessageAt.getTime();
          if (diff !== 0) return diff;
        } else if (a.lastMessageAt && !b.lastMessageAt) {
          return -1;
        } else if (!a.lastMessageAt && b.lastMessageAt) {
          return 1;
        }
        const createdDiff = b.createdAt.getTime() - a.createdAt.getTime();
        return createdDiff !== 0 ? createdDiff : b.id.localeCompare(a.id);
      });

      const skip = args.skip ?? 0;
      const take = args.take ?? filtered.length;
      const sliced = filtered.slice(skip, skip + take);

      if (!args.include) return sliced.map((c) => ({ ...c }));

      return sliced.map((conv) => {
        const msgs = Array.from(this.messages.values())
          .filter((m) => m.conversationId === conv.id)
          .sort((a, b) => {
            const diff = b.createdAt.getTime() - a.createdAt.getTime();
            return diff !== 0 ? diff : b.id.localeCompare(a.id);
          });
        const userA = this.users.get(conv.participantAId)!;
        const userB = this.users.get(conv.participantBId)!;
        return {
          ...conv,
          messages: msgs.slice(0, 1).map((m) => ({
            ...m,
            senderType: m.senderType ?? (m.senderId ? ('USER' as const) : ('AI_COMPANION' as const)),
            mediaType: m.mediaType ?? ('TEXT' as const),
            mediaKey: m.mediaKey ?? null,
            mediaMimeType: m.mediaMimeType ?? null,
            mediaSizeBytes: m.mediaSizeBytes ?? null,
            mediaDurationMs: m.mediaDurationMs ?? null,
          })),
          participantA: {
            id: userA.id,
            birthDate: userA.birthDate,
            status: userA.status,
            profile: this.profiles.get(userA.id) ?? null,
          },
          participantB: {
            id: userB.id,
            birthDate: userB.birthDate,
            status: userB.status,
            profile: this.profiles.get(userB.id) ?? null,
          },
        };
      });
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
      const created: E2eConversationRecord = {
        ...args.data,
        lastMessageAt: null,
      };
      this.conversations.set(created.id, created);
      return { ...created };
    },

    update: async (args: { where: { id: string }; data: Partial<E2eConversationRecord> }) => {
      const existing = this.conversations.get(args.where.id);
      if (!existing) throw new Error('Conversation not found');
      const updated = { ...existing, ...args.data };
      this.conversations.set(updated.id, updated);
      return { ...updated };
    },

    updateMany: async (args: {
      where: {
        id?: string | { in: string[] };
        OR?: Array<{ participantAId?: string; participantBId?: string }>;
        isReadOnly?: boolean;
      };
      data: Partial<E2eConversationRecord>;
    }) => {
      let count = 0;
      const targetIds =
        args.where.id === undefined
          ? null
          : typeof args.where.id === 'string'
            ? [args.where.id]
            : args.where.id.in;
      for (const [id, c] of this.conversations.entries()) {
        if (targetIds !== null && !targetIds.includes(id)) continue;
        if (args.where.isReadOnly !== undefined && c.isReadOnly !== args.where.isReadOnly) continue;
        if (args.where.OR) {
          const orMatches = args.where.OR.some(
            (cond) =>
              (!cond.participantAId || c.participantAId === cond.participantAId) &&
              (!cond.participantBId || c.participantBId === cond.participantBId),
          );
          if (!orMatches) continue;
        }
        this.conversations.set(id, { ...c, ...args.data });
        count += 1;
      }
      return { count };
    },
  };

  private matchesE2eMessageOr(
    m: E2eMessageRecord,
    orConditions: Array<{
      senderId?: null | { not: string };
      createdAt?: Date | { lt: Date };
      id?: { lt?: string; lte?: string };
    }>,
  ): boolean {
    return orConditions.some((cond) => {
      if ('senderId' in cond) {
        if (cond.senderId === null) return m.senderId === null;
        if (cond.senderId && typeof cond.senderId === 'object' && 'not' in cond.senderId) {
          return m.senderId !== cond.senderId.not;
        }
      }
      if (cond.createdAt instanceof Date) {
        const sameTs = m.createdAt.getTime() === cond.createdAt.getTime();
        if (!sameTs) return false;
        if (cond.id?.lt !== undefined) return m.id < cond.id.lt;
        if (cond.id?.lte !== undefined) return m.id <= cond.id.lte;
        return false;
      }
      if (cond.createdAt && typeof cond.createdAt === 'object' && 'lt' in cond.createdAt) {
        return m.createdAt.getTime() < cond.createdAt.lt.getTime();
      }
      return false;
    });
  }

  readonly message = {
    findMany: async (args: {
      where: {
        conversationId?: string | { in: string[] };
        senderType?: 'USER' | 'AI_COMPANION';
        senderId?: string | { not: string };
        readAt?: null;
        OR?: Array<{
          senderId?: null | { not: string };
          createdAt?: Date | { lt: Date };
          id?: { lt?: string };
        }>;
      };
      take?: number;
      orderBy?: unknown;
      select?: Record<string, boolean>;
    }) => {
      let rows = Array.from(this.messages.values());
      if (typeof args.where.conversationId === 'string') {
        rows = rows.filter((m) => m.conversationId === args.where.conversationId);
      } else if (args.where.conversationId && 'in' in args.where.conversationId) {
        const set = new Set(args.where.conversationId.in);
        rows = rows.filter((m) => set.has(m.conversationId));
      }
      if (args.where.senderType) {
        const expectedType = args.where.senderType;
        rows = rows.filter(
          (m) => (m.senderType ?? (m.senderId ? 'USER' : 'AI_COMPANION')) === expectedType,
        );
      }
      if (typeof args.where.senderId === 'string') {
        const senderId = args.where.senderId;
        rows = rows.filter((m) => m.senderId === senderId);
      } else if (args.where.senderId?.not) {
        const excludedSenderId = args.where.senderId.not;
        rows = rows.filter((m) => m.senderId !== excludedSenderId);
      }
      if (args.where.readAt === null) {
        rows = rows.filter((m) => m.readAt === null);
      }
      if (args.where.OR) {
        rows = rows.filter((m) => this.matchesE2eMessageOr(m, args.where.OR!));
      }

      const isAsc =
        !Array.isArray(args.orderBy) &&
        typeof args.orderBy === 'object' &&
        args.orderBy !== null &&
        (args.orderBy as { createdAt?: string }).createdAt === 'asc';
      rows.sort((a, b) => {
        const diff = isAsc
          ? a.createdAt.getTime() - b.createdAt.getTime()
          : b.createdAt.getTime() - a.createdAt.getTime();
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      });

      if (args.take !== undefined) {
        rows = rows.slice(0, args.take);
      }

      const normalized = rows.map((r) => ({
        ...r,
        senderType: r.senderType ?? (r.senderId ? ('USER' as const) : ('AI_COMPANION' as const)),
        mediaType: r.mediaType ?? ('TEXT' as const),
        mediaKey: r.mediaKey ?? null,
        mediaMimeType: r.mediaMimeType ?? null,
        mediaSizeBytes: r.mediaSizeBytes ?? null,
        mediaDurationMs: r.mediaDurationMs ?? null,
      }));

      const decorated = normalized.map((r) => {
        const parent = r.replyToMessageId ? this.messages.get(r.replyToMessageId) ?? null : null;
        return {
          ...r,
          replyToMessageId: r.replyToMessageId ?? null,
          replyTo: parent
            ? {
                id: parent.id,
                senderId: parent.senderId,
                senderType: parent.senderType ?? (parent.senderId ? 'USER' : 'AI_COMPANION'),
                body: parent.body,
                createdAt: parent.createdAt,
              }
            : null,
        };
      });

      if (args.select) {
        return decorated.map((r) => {
          const projected: Record<string, unknown> = {};
          for (const [key, enabled] of Object.entries(args.select!)) {
            if (enabled) projected[key] = r[key as keyof typeof r];
          }
          return projected;
        });
      }

      return decorated;
    },

    findFirst: async (args: { where: { id: string; conversationId: string } }) => {
      const msg = this.messages.get(args.where.id);
      if (!msg || msg.conversationId !== args.where.conversationId) return null;
      const parent = msg.replyToMessageId ? this.messages.get(msg.replyToMessageId) ?? null : null;
      return {
        ...msg,
        senderType: msg.senderType ?? (msg.senderId ? 'USER' : 'AI_COMPANION'),
        replyToMessageId: msg.replyToMessageId ?? null,
        replyTo: parent
          ? {
              id: parent.id,
              senderId: parent.senderId,
              senderType: parent.senderType ?? (parent.senderId ? 'USER' : 'AI_COMPANION'),
              body: parent.body,
              createdAt: parent.createdAt,
            }
          : null,
      };
    },

    findUnique: async (args: { where: { id: string } }) => {
      const msg = this.messages.get(args.where.id);
      if (!msg) return null;
      const conv = this.conversations.get(msg.conversationId);
      return {
        ...msg,
        senderType: msg.senderType ?? (msg.senderId ? 'USER' : 'AI_COMPANION'),
        conversation: conv
          ? { participantAId: conv.participantAId, participantBId: conv.participantBId }
          : undefined,
      };
    },

    create: async (args: {
      data: {
        id: string;
        conversationId: string;
        senderId: string | null;
        senderType?: 'USER' | 'AI_COMPANION';
        replyToMessageId?: string | null;
        mediaType?: 'TEXT' | 'IMAGE' | 'AUDIO' | 'VIDEO';
        mediaKey?: string | null;
        mediaMimeType?: string | null;
        mediaSizeBytes?: number | null;
        mediaDurationMs?: number | null;
        body: string;
        createdAt: Date;
      };
    }) => {
      const record: E2eMessageRecord = {
        ...args.data,
        senderType: args.data.senderType ?? (args.data.senderId ? 'USER' : 'AI_COMPANION'),
        replyToMessageId: args.data.replyToMessageId ?? null,
        mediaType: args.data.mediaType ?? 'TEXT',
        mediaKey: args.data.mediaKey ?? null,
        mediaMimeType: args.data.mediaMimeType ?? null,
        mediaSizeBytes: args.data.mediaSizeBytes ?? null,
        mediaDurationMs: args.data.mediaDurationMs ?? null,
        readAt: null,
      };
      this.messages.set(record.id, record);
      const parent = record.replyToMessageId
        ? this.messages.get(record.replyToMessageId) ?? null
        : null;
      return {
        ...record,
        replyTo: parent
          ? {
              id: parent.id,
              senderId: parent.senderId,
              senderType: parent.senderType ?? (parent.senderId ? 'USER' : 'AI_COMPANION'),
              body: parent.body,
              createdAt: parent.createdAt,
            }
          : null,
      };
    },

    updateMany: async (args: {
      where: {
        conversationId: string;
        senderId?: { not: string };
        OR?: Array<{ senderId?: null | { not: string } }>;
        AND?: Array<{
          OR?: Array<{ createdAt: Date | { lt: Date }; id?: { lte: string } }>;
        }>;
        readAt: null;
      };
      data: { readAt: Date };
    }) => {
      let count = 0;
      const cursorOr =
        args.where.AND?.[0]?.OR ??
        (args.where.OR as Array<{ createdAt?: Date | { lt: Date }; id?: { lte?: string } }> | undefined);
      for (const msg of this.messages.values()) {
        if (msg.conversationId !== args.where.conversationId || msg.readAt !== null) {
          continue;
        }
        if (args.where.senderId?.not && msg.senderId === args.where.senderId.not) {
          continue;
        }
        if (args.where.OR && args.where.AND) {
          if (!this.matchesE2eMessageOr(msg, args.where.OR)) {
            continue;
          }
        }
        if (!cursorOr || this.matchesE2eMessageOr(msg, cursorOr)) {
          msg.readAt = args.data.readAt;
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly report = {
    create: async (args: { data: E2eReportRecord }) => {
      const created: E2eReportRecord = { ...args.data };
      this.reports.set(created.id, created);
      return { ...created };
    },
  };

  readonly devicePushToken = {
    upsert: async (args: {
      where: { token: string };
      create: {
        id: string;
        userId: string;
        token: string;
        platform: 'ANDROID' | 'IOS' | 'WEB';
        lastSeenAt: Date;
      };
      update: {
        userId: string;
        platform: 'ANDROID' | 'IOS' | 'WEB';
        lastSeenAt: Date;
      };
    }) => {
      const existing = this.devicePushTokens.get(args.where.token);
      const now = args.create.lastSeenAt;
      const record = existing
        ? {
            ...existing,
            userId: args.update.userId,
            platform: args.update.platform,
            lastSeenAt: args.update.lastSeenAt,
            updatedAt: new Date(),
          }
        : {
            id: args.create.id,
            userId: args.create.userId,
            token: args.create.token,
            platform: args.create.platform,
            lastSeenAt: now,
            createdAt: now,
            updatedAt: now,
          };
      this.devicePushTokens.set(record.token, record);
      return { ...record };
    },
    deleteMany: async (args: {
      where: { userId?: string; token?: string | { in: string[] } };
    }) => {
      let count = 0;
      for (const [tokenKey, row] of this.devicePushTokens.entries()) {
        if (args.where.userId && row.userId !== args.where.userId) continue;
        if (typeof args.where.token === 'string' && row.token !== args.where.token) continue;
        if (
          args.where.token &&
          typeof args.where.token === 'object' &&
          'in' in args.where.token &&
          !args.where.token.in.includes(row.token)
        ) {
          continue;
        }
        this.devicePushTokens.delete(tokenKey);
        count += 1;
      }
      return { count };
    },
    findMany: async (args: { where: { userId?: { in: string[] } } }) => {
      const ids = args.where.userId?.in;
      return Array.from(this.devicePushTokens.values())
        .filter((row) => !ids || ids.includes(row.userId))
        .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime());
    },
  };

  private filterMatches(where: {
    userLowId?: string;
    userHighId?: string;
    status?: MatchStatus;
    OR?: Array<{ userLowId?: string; userHighId?: string }>;
  }): E2eMatchRecord[] {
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

  private filterJourneys(
    orClauses: Array<{ participantAId?: string; participantBId?: string }>,
  ): E2eDuoJourneyRecord[] {
    return Array.from(this.duoJourneys.values()).filter((j) =>
      orClauses.some(
        (clause) =>
          (clause.participantAId && j.participantAId === clause.participantAId) ||
          (clause.participantBId && j.participantBId === clause.participantBId),
      ),
    );
  }

  private filterConversations(where: Record<string, unknown>): E2eConversationRecord[] {
    const orParticipants =
      (where.OR as Array<{ participantAId?: string; participantBId?: string }>) ?? [];
    const andFilters =
      (where.AND as Array<{
        participantAId?: { notIn: string[] };
        participantBId?: { notIn: string[] };
      }>) ?? [];
    const blockedSet = new Set<string>();
    for (const cond of andFilters) {
      for (const id of cond.participantAId?.notIn ?? []) blockedSet.add(id);
      for (const id of cond.participantBId?.notIn ?? []) blockedSet.add(id);
    }

    return Array.from(this.conversations.values()).filter((conv) => {
      const matchesUser = orParticipants.some(
        (c) =>
          (c.participantAId && conv.participantAId === c.participantAId) ||
          (c.participantBId && conv.participantBId === c.participantBId),
      );
      if (!matchesUser) return false;
      if (blockedSet.has(conv.participantAId) || blockedSet.has(conv.participantBId)) {
        return false;
      }
      const m = this.matches.get(conv.matchId);
      if (m && m.status === MatchStatus.BLOCKED) return false;
      return true;
    });
  }
}
