import {
  AccountRole,
  AccountStatus,
  FaithPreference,
  Gender,
  JourneyStatus,
  MatchMode,
  MatchStatus,
  RelationshipMode,
} from '@prisma/client';

export interface MockChatUser {
  id: string;
  email: string;
  birthDate: Date;
  role: AccountRole;
  status: AccountStatus;
}

export interface MockChatProfile {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  avatarUrl: string | null;
  gender: Gender;
  relationshipMode: RelationshipMode;
  faithPreference: FaithPreference;
  intentions: string[];
  values: string[];
}

export interface MockChatMatch {
  id: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchMode;
  status: MatchStatus;
  matchedAt: Date;
}

export interface MockChatJourney {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  status: JourneyStatus;
}

export interface MockChatConversation {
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

export interface MockChatMessage {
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

export interface MockChatBlock {
  id: string;
  blockerUserId: string;
  blockedUserId: string;
  createdAt: Date;
}

export class InMemoryChatPrismaMock {
  readonly users = new Map<string, MockChatUser>();
  readonly profiles = new Map<string, MockChatProfile>();
  readonly matches = new Map<string, MockChatMatch>();
  readonly journeys = new Map<string, MockChatJourney>();
  readonly conversations = new Map<string, MockChatConversation>();
  readonly messages = new Map<string, MockChatMessage>();
  readonly blocks: MockChatBlock[] = [];

  reset(): void {
    this.users.clear();
    this.profiles.clear();
    this.matches.clear();
    this.journeys.clear();
    this.conversations.clear();
    this.messages.clear();
    this.blocks.length = 0;
  }

  seedUser(
    id: string,
    profileOverrides: Partial<MockChatProfile> = {},
    userOverrides: Partial<MockChatUser> = {},
  ): void {
    this.users.set(id, {
      id,
      email: userOverrides.email ?? `user-${id.slice(0, 6)}@oanyeh.local`,
      birthDate: userOverrides.birthDate ?? new Date('1996-05-15T00:00:00.000Z'),
      role: userOverrides.role ?? AccountRole.USER,
      status: userOverrides.status ?? AccountStatus.ACTIVE,
    });
    this.profiles.set(id, {
      userId: id,
      displayName: profileOverrides.displayName ?? `User-${id.slice(0, 4)}`,
      bio: profileOverrides.bio ?? 'Bio test',
      city: profileOverrides.city ?? 'Paris',
      countryCode: profileOverrides.countryCode ?? 'FR',
      latitude: profileOverrides.latitude !== undefined ? profileOverrides.latitude : 48.8566,
      longitude: profileOverrides.longitude !== undefined ? profileOverrides.longitude : 2.3522,
      avatarUrl: profileOverrides.avatarUrl ?? null,
      gender: profileOverrides.gender ?? Gender.WOMAN,
      relationshipMode: profileOverrides.relationshipMode ?? RelationshipMode.DATING,
      faithPreference: profileOverrides.faithPreference ?? FaithPreference.WITHOUT_FAITH,
      intentions: profileOverrides.intentions ?? ['SERIOUS_RELATIONSHIP'],
      values: profileOverrides.values ?? ['HONESTY'],
    });
  }

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }

  readonly user = {
    findUnique: async (args: { where: { id: string } }) => {
      return this.users.get(args.where.id) ?? null;
    },
  };

  readonly userProfile = {
    findUnique: async (args: { where: { userId: string } }) => {
      return this.profiles.get(args.where.userId) ?? null;
    },
  };

  readonly userBlock = {
    findFirst: async (args: {
      where: { OR?: Array<{ blockerUserId: string; blockedUserId: string }> };
    }) => {
      const or = args.where.OR ?? [];
      return (
        this.blocks.find((b) =>
          or.some(
            (c) => b.blockerUserId === c.blockerUserId && b.blockedUserId === c.blockedUserId,
          ),
        ) ?? null
      );
    },
    findMany: async (args: {
      where: { OR?: Array<{ blockerUserId?: string; blockedUserId?: string }> };
    }) => {
      const or = args.where.OR ?? [];
      return this.blocks.filter((b) =>
        or.some(
          (c) =>
            (c.blockerUserId && b.blockerUserId === c.blockerUserId) ||
            (c.blockedUserId && b.blockedUserId === c.blockedUserId),
        ),
      );
    },
  };

  readonly userConsent = {
    findMany: async () => [],
  };

  readonly match = {
    findUnique: async (args: { where: { id: string } }) => {
      const m = this.matches.get(args.where.id);
      if (!m) return null;
      const conv = Array.from(this.conversations.values()).find((c) => c.matchId === m.id) ?? null;
      const journey = Array.from(this.journeys.values()).find((j) => j.matchId === m.id) ?? null;
      const userLow = this.users.get(m.userLowId);
      const userHigh = this.users.get(m.userHighId);
      return {
        ...m,
        conversation: conv ? { id: conv.id } : null,
        journey: journey ? { id: journey.id } : null,
        userLow: {
          id: m.userLowId,
          profile: this.profiles.get(m.userLowId) ?? null,
          status: userLow?.status ?? AccountStatus.ACTIVE,
        },
        userHigh: {
          id: m.userHighId,
          profile: this.profiles.get(m.userHighId) ?? null,
          status: userHigh?.status ?? AccountStatus.ACTIVE,
        },
      };
    },
  };

  readonly duoJourney = {
    findUnique: async (args: { where: { id: string } }) => {
      return this.journeys.get(args.where.id) ?? null;
    },
  };

  readonly conversation = {
    findUnique: async (args: {
      where: { id?: string; matchId?: string };
      include?: Record<string, unknown>;
    }) => {
      const conv = args.where.id
        ? this.conversations.get(args.where.id)
        : Array.from(this.conversations.values()).find((c) => c.matchId === args.where.matchId);
      if (!conv) return null;
      const match = this.matches.get(conv.matchId);
      const userA = this.users.get(conv.participantAId);
      const userB = this.users.get(conv.participantBId);
      const journey = Array.from(this.journeys.values()).find((j) => j.matchId === conv.matchId) ?? null;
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
                tiers: [],
                summaries: [],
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
    findMany: async (args: { where: Record<string, unknown>; skip?: number; take?: number }) => {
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
        if (createdDiff !== 0) return createdDiff;
        return b.id.localeCompare(a.id);
      });
      const skip = args.skip ?? 0;
      const take = args.take ?? filtered.length;
      const sliced = filtered.slice(skip, skip + take);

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
          messages: msgs.slice(0, 1).map((m) => this.decorateMessage(m)),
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
    update: async (args: {
      where: { id: string };
      data: { lastMessageAt?: Date; aiCompanionEnabled?: boolean; lastAiMessageAt?: Date | null };
    }) => {
      const existing = this.conversations.get(args.where.id);
      if (!existing) throw new Error('Conversation not found');
      if (args.data.lastMessageAt !== undefined) {
        existing.lastMessageAt = args.data.lastMessageAt;
      }
      if (args.data.aiCompanionEnabled !== undefined) {
        existing.aiCompanionEnabled = args.data.aiCompanionEnabled;
      }
      if (args.data.lastAiMessageAt !== undefined) {
        existing.lastAiMessageAt = args.data.lastAiMessageAt;
      }
      return {
        ...existing,
        aiCompanionEnabled: existing.aiCompanionEnabled ?? true,
        lastAiMessageAt: existing.lastAiMessageAt ?? null,
      };
    },
  };

  private matchesMessageOr(
    m: MockChatMessage,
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
        senderId?: { not: string };
        readAt?: null;
        OR?: Array<{
          senderId?: null | { not: string };
          createdAt?: Date | { lt: Date };
          id?: { lt?: string };
        }>;
      };
      take?: number;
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
      if (args.where.senderId?.not) {
        rows = rows.filter((m) => m.senderId !== args.where.senderId!.not);
      }
      if (args.where.readAt === null) {
        rows = rows.filter((m) => m.readAt === null);
      }
      if (args.where.OR) {
        rows = rows.filter((m) => this.matchesMessageOr(m, args.where.OR!));
      }

      rows.sort((a, b) => {
        const diff = b.createdAt.getTime() - a.createdAt.getTime();
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      });

      if (args.take !== undefined) {
        rows = rows.slice(0, args.take);
      }
      return rows.map((m) => this.decorateMessage(m));
    },
    findFirst: async (args: { where: { id: string; conversationId: string } }) => {
      const msg = this.messages.get(args.where.id);
      if (!msg || msg.conversationId !== args.where.conversationId) return null;
      return this.decorateMessage(msg);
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
      const senderType = args.data.senderType ?? (args.data.senderId ? 'USER' : 'AI_COMPANION');
      const record: MockChatMessage = {
        id: args.data.id,
        conversationId: args.data.conversationId,
        senderId: args.data.senderId,
        senderType,
        replyToMessageId: args.data.replyToMessageId ?? null,
        mediaType: args.data.mediaType ?? 'TEXT',
        mediaKey: args.data.mediaKey ?? null,
        mediaMimeType: args.data.mediaMimeType ?? null,
        mediaSizeBytes: args.data.mediaSizeBytes ?? null,
        mediaDurationMs: args.data.mediaDurationMs ?? null,
        body: args.data.body,
        readAt: null,
        createdAt: args.data.createdAt,
      };
      this.messages.set(record.id, record);
      return this.decorateMessage(record);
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
          if (!this.matchesMessageOr(msg, args.where.OR)) {
            continue;
          }
        }
        if (!cursorOr || this.matchesMessageOr(msg, cursorOr)) {
          msg.readAt = args.data.readAt;
          count += 1;
        }
      }
      return { count };
    },
  };

  private filterConversations(where: Record<string, unknown>): MockChatConversation[] {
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
      if (m && m.status === MatchStatus.BLOCKED) {
        return false;
      }

      return true;
    });
  }

  private decorateMessage(msg: MockChatMessage) {
    const parent = msg.replyToMessageId ? this.messages.get(msg.replyToMessageId) ?? null : null;
    return {
      ...msg,
      senderType: msg.senderType ?? (msg.senderId ? 'USER' : 'AI_COMPANION'),
      replyToMessageId: msg.replyToMessageId ?? null,
      mediaType: msg.mediaType ?? ('TEXT' as const),
      mediaKey: msg.mediaKey ?? null,
      mediaMimeType: msg.mediaMimeType ?? null,
      mediaSizeBytes: msg.mediaSizeBytes ?? null,
      mediaDurationMs: msg.mediaDurationMs ?? null,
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
  }
}
