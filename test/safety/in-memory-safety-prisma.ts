import {
  AccountRole,
  AccountStatus,
  ConsentType,
  FaithPreference,
  Gender,
  JourneyStatus,
  MatchMode,
  MatchStatus,
  QuestionCategory,
  QuestionStatus,
  QuestionType,
  RelationshipMode,
  ReportContextType,
  ReportReason,
  ReportStatus,
  TierStatus,
  VerificationChannel,
} from '@prisma/client';

export interface UserRecord {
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

export interface UserProfileRecord {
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

export interface ConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export interface VerificationCodeRecord {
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

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenFamilyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
  createdAt: Date;
}

export interface DailySuggestionRecord {
  id: string;
  userId: string;
  suggestedUserId: string;
  suggestionDateUtc: Date;
  rank: number;
  reasonTags: string[];
  createdAt: Date;
}

export interface UserBlockRecord {
  id: string;
  blockerUserId: string;
  blockedUserId: string;
  createdAt: Date;
}

export interface MatchRecord {
  id: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchMode;
  status: MatchStatus;
  matchedAt: Date;
  closedAt: Date | null;
  closedById: string | null;
}

export interface DuoJourneyRecord {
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

export interface JourneyTierProgressRecord {
  id: string;
  journeyId: string;
  tierNumber: number;
  status: TierStatus;
  questionsCount: number;
  unlockedAt: Date | null;
  completedAt: Date | null;
}

export interface QuestionRecord {
  id: string;
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  status: QuestionStatus;
}

export interface QuestionVariantRecord {
  id: string;
  questionId: string;
  faithMode: FaithPreference;
  promptText: string;
  helperText: string | null;
}

export interface QuestionOptionRecord {
  id: string;
  variantId: string;
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface JourneyQuestionRecord {
  id: string;
  tierProgressId: string;
  questionId: string;
  orderIndex: number;
}

export interface JourneyAnswerRecord {
  id: string;
  journeyId: string;
  tierProgressId: string;
  journeyQuestionId: string;
  authorUserId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface ConversationRecord {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  isReadOnly: boolean;
  lastMessageAt: Date | null;
  createdAt: Date;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface ReportEntityRecord {
  id: string;
  reporterId: string;
  reportedUserId: string;
  contextType: ReportContextType;
  contextId: string | null;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: Date;
}

export class InMemorySafetyPrismaMock {
  readonly users = new Map<string, UserRecord>();
  readonly profiles = new Map<string, UserProfileRecord>();
  readonly consents: ConsentRecord[] = [];
  readonly verificationCodes = new Map<string, VerificationCodeRecord>();
  readonly refreshTokens = new Map<string, RefreshTokenRecord>();
  readonly dailySuggestions: DailySuggestionRecord[] = [];
  readonly userBlocks: UserBlockRecord[] = [];
  readonly matches = new Map<string, MatchRecord>();
  readonly duoJourneys = new Map<string, DuoJourneyRecord>();
  readonly tierProgresses = new Map<string, JourneyTierProgressRecord>();
  readonly questions = new Map<string, QuestionRecord>();
  readonly questionVariants: QuestionVariantRecord[] = [];
  readonly questionOptions: QuestionOptionRecord[] = [];
  readonly journeyQuestions = new Map<string, JourneyQuestionRecord>();
  readonly journeyAnswers = new Map<string, JourneyAnswerRecord>();
  readonly conversations = new Map<string, ConversationRecord>();
  readonly messages = new Map<string, MessageRecord>();
  readonly reports = new Map<string, ReportEntityRecord>();

  reset(): void {
    this.users.clear();
    this.profiles.clear();
    this.consents.length = 0;
    this.verificationCodes.clear();
    this.refreshTokens.clear();
    this.dailySuggestions.length = 0;
    this.userBlocks.length = 0;
    this.matches.clear();
    this.duoJourneys.clear();
    this.tierProgresses.clear();
    this.questions.clear();
    this.questionVariants.length = 0;
    this.questionOptions.length = 0;
    this.journeyQuestions.clear();
    this.journeyAnswers.clear();
    this.conversations.clear();
    this.messages.clear();
    this.reports.clear();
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
      include?: { profile?: boolean | { select?: { userId?: boolean } } };
      select?: { id?: boolean; status?: boolean };
    }) => {
      let found: UserRecord | null = null;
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
      if (!found) {
        return null;
      }
      if (args.select) {
        return {
          ...(args.select.id ? { id: found.id } : {}),
          ...(args.select.status ? { status: found.status } : {}),
        };
      }
      const profile = this.profiles.get(found.id) ?? null;
      return {
        ...found,
        profile: profile ? { ...profile } : null,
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
      };
      this.users.set(record.id, record);
      return { ...record, profile: null };
    },
    update: async (args: { where: { id: string }; data: Partial<UserRecord> }) => {
      const existing = this.users.get(args.where.id);
      if (!existing) {
        throw new Error(`User ${args.where.id} not found`);
      }
      const updated: UserRecord = {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      };
      this.users.set(updated.id, updated);
      const profile = this.profiles.get(updated.id) ?? null;
      return { ...updated, profile: profile ? { ...profile } : null };
    },
  };

  readonly userProfile = {
    updateMany: async (args: { where: { userId: string }; data: Partial<UserProfileRecord> }) => {
      const existing = this.profiles.get(args.where.userId);
      if (!existing) {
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
    findMany: async (args: { where: { userId: string } }) => {
      return this.consents
        .filter((c) => c.userId === args.where.userId)
        .sort((a, b) => a.grantedAt.getTime() - b.grantedAt.getTime())
        .map((c) => ({ ...c }));
    },
    create: async (args: {
      data: {
        id: string;
        userId: string;
        consentType: ConsentType;
        policyVersion: string;
        grantedAt: Date;
      };
    }) => {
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
    }) => {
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
    }) => {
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
        if (matches) {
          this.dailySuggestions.splice(i, 1);
        }
      }
      return { count: before - this.dailySuggestions.length };
    },
  };

  readonly userBlock = {
    upsert: async (args: {
      where: { blockerUserId_blockedUserId: { blockerUserId: string; blockedUserId: string } };
      create: { blockerUserId: string; blockedUserId: string; createdAt: Date };
    }) => {
      const existing = this.userBlocks.find(
        (b) =>
          b.blockerUserId === args.where.blockerUserId_blockedUserId.blockerUserId &&
          b.blockedUserId === args.where.blockerUserId_blockedUserId.blockedUserId,
      );
      if (existing) {
        return { ...existing };
      }
      const created: UserBlockRecord = {
        id: `block-${this.userBlocks.length + 1}`,
        blockerUserId: args.create.blockerUserId,
        blockedUserId: args.create.blockedUserId,
        createdAt: args.create.createdAt,
      };
      this.userBlocks.push(created);
      return { ...created };
    },
  };

  readonly match = {
    findMany: async (args: {
      where: {
        userLowId?: string;
        userHighId?: string;
        OR?: Array<{ userLowId?: string; userHighId?: string }>;
        status?: MatchStatus;
      };
    }) => {
      return Array.from(this.matches.values())
        .filter((m) => {
          if (args.where.status && m.status !== args.where.status) return false;
          if (args.where.userLowId && m.userLowId !== args.where.userLowId) return false;
          if (args.where.userHighId && m.userHighId !== args.where.userHighId) return false;
          if (args.where.OR) {
            const orMatch = args.where.OR.some(
              (cond) =>
                (cond.userLowId && m.userLowId === cond.userLowId) ||
                (cond.userHighId && m.userHighId === cond.userHighId),
            );
            if (!orMatch) return false;
          }
          return true;
        })
        .map((m) => ({ id: m.id }));
    },
    updateMany: async (args: {
      where: { id: { in: string[] }; status?: MatchStatus };
      data: Partial<MatchRecord>;
    }) => {
      let count = 0;
      for (const [id, record] of this.matches.entries()) {
        if (!args.where.id.in.includes(id)) continue;
        if (args.where.status && record.status !== args.where.status) continue;
        this.matches.set(id, { ...record, ...args.data });
        count += 1;
      }
      return { count };
    },
  };

  readonly duoJourney = {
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
    updateMany: async (args: {
      where: { id: { in: string[] } };
      data: Partial<DuoJourneyRecord>;
    }) => {
      let count = 0;
      for (const [id, record] of this.duoJourneys.entries()) {
        if (!args.where.id.in.includes(id)) continue;
        this.duoJourneys.set(id, { ...record, ...args.data, updatedAt: new Date() });
        count += 1;
      }
      return { count };
    },
  };

  readonly conversation = {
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
    updateMany: async (args: {
      where: { id: { in: string[] } };
      data: Partial<ConversationRecord>;
    }) => {
      let count = 0;
      for (const [id, record] of this.conversations.entries()) {
        if (!args.where.id.in.includes(id)) continue;
        this.conversations.set(id, { ...record, ...args.data });
        count += 1;
      }
      return { count };
    },
  };

  readonly message = {
    findUnique: async (args: { where: { id: string } }) => {
      const msg = this.messages.get(args.where.id);
      if (!msg) return null;
      const conv = this.conversations.get(msg.conversationId);
      if (!conv) return null;
      return {
        id: msg.id,
        senderId: msg.senderId,
        conversation: {
          participantAId: conv.participantAId,
          participantBId: conv.participantBId,
        },
      };
    },
    findMany: async (args: { where: { senderId: string } }) => {
      return Array.from(this.messages.values())
        .filter((m) => m.senderId === args.where.senderId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((m) => ({
          conversationId: m.conversationId,
          body: m.body,
          createdAt: m.createdAt,
        }));
    },
  };

  readonly journeyAnswer = {
    findUnique: async (args: { where: { id: string } }) => {
      const ans = this.journeyAnswers.get(args.where.id);
      if (!ans) return null;
      const tier = this.tierProgresses.get(ans.tierProgressId);
      const journey = this.duoJourneys.get(ans.journeyId);
      if (!tier || !journey) return null;
      return {
        id: ans.id,
        authorUserId: ans.authorUserId,
        tierProgress: { status: tier.status },
        journey: {
          participantAId: journey.participantAId,
          participantBId: journey.participantBId,
        },
      };
    },
    findMany: async (args: { where: { authorUserId: string } }) => {
      return Array.from(this.journeyAnswers.values())
        .filter((a) => a.authorUserId === args.where.authorUserId)
        .sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime())
        .map((a) => {
          const journey = this.duoJourneys.get(a.journeyId)!;
          const tier = this.tierProgresses.get(a.tierProgressId)!;
          const jq = this.journeyQuestions.get(a.journeyQuestionId)!;
          const variants = this.questionVariants
            .filter((v) => v.questionId === jq.questionId)
            .map((v) => ({
              ...v,
              options: this.questionOptions.filter((o) => o.variantId === v.id),
            }));
          return {
            ...a,
            journey: { faithMode: journey.faithMode },
            tierProgress: { tierNumber: tier.tierNumber },
            journeyQuestion: {
              ...jq,
              question: {
                ...this.questions.get(jq.questionId)!,
                variants,
              },
            },
          };
        });
    },
  };

  readonly report = {
    create: async (args: { data: ReportEntityRecord }) => {
      const created: ReportEntityRecord = { ...args.data };
      this.reports.set(created.id, created);
      return { ...created };
    },
  };
}
