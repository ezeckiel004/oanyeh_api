import { randomUUID } from 'crypto';
import {
  AccountRole,
  AccountStatus,
  FaithPreference,
  JourneyStatus,
  MatchStatus,
  ModerationAction,
  QuestionCategory,
  QuestionStatus,
  QuestionType,
  ReportContextType,
  ReportReason,
  ReportStatus,
  TierStatus,
} from '@prisma/client';

export interface InMemoryUser {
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

export interface InMemoryUserProfile {
  userId: string;
  displayName: string;
  bio: string | null;
  isDiscoverable: boolean;
}

export interface InMemoryRefreshToken {
  id: string;
  userId: string;
  tokenFamilyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
  createdAt: Date;
}

export interface InMemoryQuestion {
  id: string;
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  status: QuestionStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface InMemoryQuestionVariant {
  id: string;
  questionId: string;
  faithMode: FaithPreference;
  promptText: string;
  helperText: string | null;
}

export interface InMemoryQuestionOption {
  id: string;
  variantId: string;
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface InMemoryMatch {
  id: string;
  userLowId: string;
  userHighId: string;
  status: MatchStatus;
  closedAt: Date | null;
  closedById: string | null;
}

export interface InMemoryDuoJourney {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  status: JourneyStatus;
}

export interface InMemoryTierProgress {
  id: string;
  journeyId: string;
  tierNumber: number;
  status: TierStatus;
}

export interface InMemoryJourneyAnswer {
  id: string;
  journeyId: string;
  tierProgressId: string;
  authorUserId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
}

export interface InMemoryConversation {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  isReadOnly: boolean;
}

export interface InMemoryMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
}

export interface InMemoryReport {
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

export interface InMemoryModerationLog {
  id: string;
  reportId: string | null;
  actorId: string;
  targetUserId: string;
  action: ModerationAction;
  reasonCode: string;
  createdAt: Date;
}

export class InMemoryAdminPrismaMock {
  readonly users = new Map<string, InMemoryUser>();
  readonly profiles = new Map<string, InMemoryUserProfile>();
  readonly refreshTokens = new Map<string, InMemoryRefreshToken>();
  readonly questions = new Map<string, InMemoryQuestion>();
  readonly questionVariants: InMemoryQuestionVariant[] = [];
  readonly questionOptions: InMemoryQuestionOption[] = [];
  readonly matches = new Map<string, InMemoryMatch>();
  readonly duoJourneys = new Map<string, InMemoryDuoJourney>();
  readonly tierProgresses = new Map<string, InMemoryTierProgress>();
  readonly journeyAnswers = new Map<string, InMemoryJourneyAnswer>();
  readonly conversations = new Map<string, InMemoryConversation>();
  readonly messages = new Map<string, InMemoryMessage>();
  readonly reports = new Map<string, InMemoryReport>();
  readonly moderationLogs: InMemoryModerationLog[] = [];

  reset(): void {
    this.users.clear();
    this.profiles.clear();
    this.refreshTokens.clear();
    this.questions.clear();
    this.questionVariants.length = 0;
    this.questionOptions.length = 0;
    this.matches.clear();
    this.duoJourneys.clear();
    this.tierProgresses.clear();
    this.journeyAnswers.clear();
    this.conversations.clear();
    this.messages.clear();
    this.reports.clear();
    this.moderationLogs.length = 0;
  }

  async $queryRaw(_query: unknown): Promise<number> {
    return 1;
  }

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }

  private buildQuestionWithVariants(question: InMemoryQuestion) {
    const variants = this.questionVariants
      .filter((v) => v.questionId === question.id)
      .map((variant) => ({
        ...variant,
        options: this.questionOptions
          .filter((o) => o.variantId === variant.id)
          .sort((a, b) => a.orderIndex - b.orderIndex),
      }));
    return { ...question, variants };
  }

  readonly user = {
    findUnique: async (args: { where: { id?: string } }) => {
      if (args.where.id) {
        return this.users.get(args.where.id) ?? null;
      }
      return null;
    },
    update: async (args: { where: { id: string }; data: Partial<InMemoryUser> }) => {
      const existing = this.users.get(args.where.id);
      if (!existing) {
        throw new Error(`User not found: ${args.where.id}`);
      }
      const updated: InMemoryUser = { ...existing, ...args.data, updatedAt: new Date() };
      this.users.set(existing.id, updated);
      return updated;
    },
  };

  readonly userProfile = {
    findUnique: async (args: { where: { userId: string } }) => {
      return this.profiles.get(args.where.userId) ?? null;
    },
    updateMany: async (args: { where: { userId: string }; data: Partial<InMemoryUserProfile> }) => {
      const existing = this.profiles.get(args.where.userId);
      if (!existing) {
        return { count: 0 };
      }
      this.profiles.set(args.where.userId, { ...existing, ...args.data });
      return { count: 1 };
    },
  };

  readonly refreshToken = {
    updateMany: async (args: {
      where: { userId: string; revokedAt: null };
      data: { revokedAt: Date };
    }) => {
      let count = 0;
      for (const [id, token] of this.refreshTokens.entries()) {
        if (token.userId === args.where.userId && token.revokedAt === null) {
          this.refreshTokens.set(id, { ...token, revokedAt: args.data.revokedAt });
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly question = {
    findMany: async (args: {
      where?: { tierNumber?: number; status?: QuestionStatus };
      skip?: number;
      take?: number;
    }) => {
      const filtered = Array.from(this.questions.values())
        .filter((q) => {
          if (args.where?.tierNumber !== undefined && q.tierNumber !== args.where.tierNumber) {
            return false;
          }
          if (args.where?.status !== undefined && q.status !== args.where.status) {
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (a.tierNumber !== b.tierNumber) {
            return a.tierNumber - b.tierNumber;
          }
          return b.createdAt.getTime() - a.createdAt.getTime();
        });

      const start = args.skip ?? 0;
      const sliced = args.take !== undefined ? filtered.slice(start, start + args.take) : filtered;
      return sliced.map((q) => this.buildQuestionWithVariants(q));
    },
    count: async (args: { where?: { tierNumber?: number; status?: QuestionStatus } }) => {
      return Array.from(this.questions.values()).filter((q) => {
        if (args.where?.tierNumber !== undefined && q.tierNumber !== args.where.tierNumber) {
          return false;
        }
        if (args.where?.status !== undefined && q.status !== args.where.status) {
          return false;
        }
        return true;
      }).length;
    },
    findUnique: async (args: { where: { id?: string; code?: string } }) => {
      let found: InMemoryQuestion | null = null;
      if (args.where.id) {
        found = this.questions.get(args.where.id) ?? null;
      } else if (args.where.code) {
        found = Array.from(this.questions.values()).find((q) => q.code === args.where.code) ?? null;
      }
      return found ? this.buildQuestionWithVariants(found) : null;
    },
    findUniqueOrThrow: async (args: { where: { id: string } }) => {
      const found = this.questions.get(args.where.id);
      if (!found) {
        throw new Error(`Question not found: ${args.where.id}`);
      }
      return this.buildQuestionWithVariants(found);
    },
    create: async (args: {
      data: {
        id: string;
        code: string;
        tierNumber: number;
        category: QuestionCategory;
        questionType: QuestionType;
        status: QuestionStatus;
        variants: {
          create: Array<{
            faithMode: FaithPreference;
            promptText: string;
            helperText: string | null;
            options?: {
              create: Array<{ optionKey: string; label: string; orderIndex: number }>;
            };
          }>;
        };
      };
    }) => {
      const duplicate = Array.from(this.questions.values()).some((q) => q.code === args.data.code);
      if (duplicate) {
        const err = new Error('Unique constraint failed') as Error & { code: string };
        err.code = 'P2002';
        throw err;
      }

      const now = new Date();
      const q: InMemoryQuestion = {
        id: args.data.id,
        code: args.data.code,
        tierNumber: args.data.tierNumber,
        category: args.data.category,
        questionType: args.data.questionType,
        status: args.data.status,
        createdAt: now,
        updatedAt: now,
      };
      this.questions.set(q.id, q);

      for (const v of args.data.variants.create) {
        const variantId = randomUUID();
        this.questionVariants.push({
          id: variantId,
          questionId: q.id,
          faithMode: v.faithMode,
          promptText: v.promptText,
          helperText: v.helperText,
        });
        for (const opt of v.options?.create ?? []) {
          this.questionOptions.push({
            id: randomUUID(),
            variantId,
            optionKey: opt.optionKey,
            label: opt.label,
            orderIndex: opt.orderIndex,
          });
        }
      }

      return this.buildQuestionWithVariants(q);
    },
    update: async (args: { where: { id: string }; data: Partial<InMemoryQuestion> }) => {
      const existing = this.questions.get(args.where.id);
      if (!existing) {
        throw new Error(`Question not found: ${args.where.id}`);
      }
      const updated: InMemoryQuestion = {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      };
      this.questions.set(existing.id, updated);
      return this.buildQuestionWithVariants(updated);
    },
  };

  readonly questionVariant = {
    upsert: async (args: {
      where: { questionId_faithMode: { questionId: string; faithMode: FaithPreference } };
      create: {
        questionId: string;
        faithMode: FaithPreference;
        promptText: string;
        helperText: string | null;
      };
      update: {
        promptText: string;
        helperText: string | null;
      };
    }) => {
      const { questionId, faithMode } = args.where.questionId_faithMode;
      const idx = this.questionVariants.findIndex(
        (v) => v.questionId === questionId && v.faithMode === faithMode,
      );
      if (idx >= 0) {
        this.questionVariants[idx] = {
          ...this.questionVariants[idx],
          promptText: args.update.promptText,
          helperText: args.update.helperText,
        };
        return this.questionVariants[idx];
      }
      const created: InMemoryQuestionVariant = {
        id: randomUUID(),
        questionId: args.create.questionId,
        faithMode: args.create.faithMode,
        promptText: args.create.promptText,
        helperText: args.create.helperText,
      };
      this.questionVariants.push(created);
      return created;
    },
  };

  readonly questionOption = {
    deleteMany: async (args: { where: { variantId: string } }) => {
      let count = 0;
      for (let i = this.questionOptions.length - 1; i >= 0; i -= 1) {
        if (this.questionOptions[i].variantId === args.where.variantId) {
          this.questionOptions.splice(i, 1);
          count += 1;
        }
      }
      return { count };
    },
    createMany: async (args: {
      data: Array<{ variantId: string; optionKey: string; label: string; orderIndex: number }>;
    }) => {
      for (const item of args.data) {
        this.questionOptions.push({
          id: randomUUID(),
          ...item,
        });
      }
      return { count: args.data.length };
    },
  };

  readonly report = {
    findMany: async (args: { where?: { status?: ReportStatus }; skip?: number; take?: number }) => {
      const filtered = Array.from(this.reports.values())
        .filter((r) => (args.where?.status !== undefined ? r.status === args.where.status : true))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const start = args.skip ?? 0;
      return args.take !== undefined ? filtered.slice(start, start + args.take) : filtered;
    },
    count: async (args: { where?: { status?: ReportStatus } }) => {
      return Array.from(this.reports.values()).filter((r) =>
        args.where?.status !== undefined ? r.status === args.where.status : true,
      ).length;
    },
    findUnique: async (args: { where: { id: string } }) => {
      return this.reports.get(args.where.id) ?? null;
    },
    update: async (args: { where: { id: string }; data: Partial<InMemoryReport> }) => {
      const existing = this.reports.get(args.where.id);
      if (!existing) {
        throw new Error(`Report not found: ${args.where.id}`);
      }
      const updated: InMemoryReport = { ...existing, ...args.data };
      this.reports.set(existing.id, updated);
      return updated;
    },
    updateMany: async (args: {
      where: { id: string; status: { in: ReportStatus[] } };
      data: Partial<InMemoryReport>;
    }) => {
      const existing = this.reports.get(args.where.id);
      if (!existing || !args.where.status.in.includes(existing.status)) {
        return { count: 0 };
      }
      const updated: InMemoryReport = { ...existing, ...args.data };
      this.reports.set(existing.id, updated);
      return { count: 1 };
    },
  };

  readonly moderationLog = {
    create: async (args: { data: InMemoryModerationLog }) => {
      this.moderationLogs.push({ ...args.data });
      return args.data;
    },
  };

  readonly message = {
    findUnique: async (args: { where: { id: string } }) => {
      return this.messages.get(args.where.id) ?? null;
    },
  };

  readonly journeyAnswer = {
    findUnique: async (args: { where: { id: string } }) => {
      const ans = this.journeyAnswers.get(args.where.id);
      if (!ans) {
        return null;
      }
      const tp = this.tierProgresses.get(ans.tierProgressId);
      return {
        ...ans,
        tierProgress: { status: tp?.status ?? TierStatus.LOCKED },
      };
    },
  };

  readonly match = {
    updateMany: async (args: {
      where: {
        OR: Array<{ userLowId?: string; userHighId?: string }>;
        status: MatchStatus;
      };
      data: { status: MatchStatus; closedAt: Date; closedById: string };
    }) => {
      const targetId = args.where.OR[0]?.userLowId ?? args.where.OR[1]?.userHighId;
      let count = 0;
      for (const [id, m] of this.matches.entries()) {
        if (
          m.status === args.where.status &&
          (m.userLowId === targetId || m.userHighId === targetId)
        ) {
          this.matches.set(id, { ...m, ...args.data });
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly duoJourney = {
    updateMany: async (args: {
      where: {
        OR: Array<{ participantAId?: string; participantBId?: string }>;
        status: { in: JourneyStatus[] };
      };
      data: { status: JourneyStatus };
    }) => {
      const targetId = args.where.OR[0]?.participantAId ?? args.where.OR[1]?.participantBId;
      let count = 0;
      for (const [id, j] of this.duoJourneys.entries()) {
        if (
          args.where.status.in.includes(j.status) &&
          (j.participantAId === targetId || j.participantBId === targetId)
        ) {
          this.duoJourneys.set(id, { ...j, ...args.data });
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly conversation = {
    updateMany: async (args: {
      where: {
        OR: Array<{ participantAId?: string; participantBId?: string }>;
        isReadOnly: boolean;
      };
      data: { isReadOnly: boolean };
    }) => {
      const targetId = args.where.OR[0]?.participantAId ?? args.where.OR[1]?.participantBId;
      let count = 0;
      for (const [id, c] of this.conversations.entries()) {
        if (
          c.isReadOnly === args.where.isReadOnly &&
          (c.participantAId === targetId || c.participantBId === targetId)
        ) {
          this.conversations.set(id, { ...c, ...args.data });
          count += 1;
        }
      }
      return { count };
    },
  };
}
