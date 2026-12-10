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
  SummaryStatus,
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
}

export interface MockUserConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export interface MockMatchRecord {
  id: string;
  userLowId: string;
  userHighId: string;
  effectiveMode: MatchMode;
  status: MatchStatus;
  matchedAt: Date;
}

export interface MockQuestionOptionRecord {
  id: string;
  variantId: string;
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface MockQuestionVariantRecord {
  id: string;
  questionId: string;
  faithMode: FaithPreference;
  promptText: string;
  helperText: string | null;
  options: MockQuestionOptionRecord[];
}

export interface MockQuestionRecord {
  id: string;
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  status: QuestionStatus;
  isAiGenerated?: boolean;
  duoJourneyId?: string | null;
  variants: MockQuestionVariantRecord[];
}

export interface MockJourneyQuestionRecord {
  id: string;
  tierProgressId: string;
  questionId: string;
  orderIndex: number;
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

export interface MockJourneyAnswerRecord {
  id: string;
  journeyId: string;
  tierProgressId: string;
  journeyQuestionId: string;
  authorUserId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface MockTierSummaryRecord {
  id: string;
  tierProgressId: string;
  journeyId: string;
  tierNumber: number;
  status: SummaryStatus;
}

export class InMemoryJourneyPrismaMock {
  readonly users = new Map<string, MockUserRecord>();
  readonly profiles = new Map<string, MockUserProfileRecord>();
  readonly consents: MockUserConsentRecord[] = [];
  readonly matches = new Map<string, MockMatchRecord>();
  readonly questions = new Map<string, MockQuestionRecord>();
  readonly duoJourneys = new Map<string, MockDuoJourneyRecord>();
  readonly tierProgresses = new Map<string, MockJourneyTierProgressRecord>();
  readonly journeyQuestions = new Map<string, MockJourneyQuestionRecord>();
  readonly journeyAnswers: MockJourneyAnswerRecord[] = [];
  readonly tierSummaries = new Map<string, MockTierSummaryRecord>();

  reset(): void {
    this.users.clear();
    this.profiles.clear();
    this.consents.length = 0;
    this.matches.clear();
    this.questions.clear();
    this.duoJourneys.clear();
    this.tierProgresses.clear();
    this.journeyQuestions.clear();
    this.journeyAnswers.length = 0;
    this.tierSummaries.clear();
  }

  seedPublishedQuestions(tiers: readonly number[] = [1, 2, 3, 4, 5], perTier = 10): void {
    for (const tier of tiers) {
      for (let i = 1; i <= perTier; i += 1) {
        const tierHex = String(tier).padStart(4, '0');
        const idxHex = String(i).padStart(12, '0');
        const questionId = `aaaaaaaa-${tierHex}-4000-8000-${idxHex}`;
        const withFaithId = `bbbbbbbb-${tierHex}-4000-8000-${idxHex}`;
        const withoutFaithId = `cccccccc-${tierHex}-4000-8000-${idxHex}`;
        this.questions.set(questionId, {
          id: questionId,
          code: `T${tier}_Q${String(i).padStart(2, '0')}`,
          tierNumber: tier,
          category: 'VALUES',
          questionType: 'CHOICE_WITH_NOTE',
          status: 'PUBLISHED',
          isAiGenerated: false,
          duoJourneyId: null,
          variants: [
            {
              id: withFaithId,
              questionId,
              faithMode: 'WITH_FAITH',
              promptText: `[FOI] Palier ${tier} Question ${i}`,
              helperText: `Aide foi ${tier}.${i}`,
              options: [
                {
                  id: `opt-f-1-${tier}-${i}`,
                  variantId: withFaithId,
                  optionKey: 'OPTION_1',
                  label: `Choix foi 1 (${tier}.${i})`,
                  orderIndex: 1,
                },
                {
                  id: `opt-f-2-${tier}-${i}`,
                  variantId: withFaithId,
                  optionKey: 'OPTION_2',
                  label: `Choix foi 2 (${tier}.${i})`,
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
              options: [
                {
                  id: `opt-s-1-${tier}-${i}`,
                  variantId: withoutFaithId,
                  optionKey: 'OPTION_1',
                  label: `Choix sans foi 1 (${tier}.${i})`,
                  orderIndex: 1,
                },
                {
                  id: `opt-s-2-${tier}-${i}`,
                  variantId: withoutFaithId,
                  optionKey: 'OPTION_2',
                  label: `Choix sans foi 2 (${tier}.${i})`,
                  orderIndex: 2,
                },
              ],
            },
          ],
        });
      }
    }
  }

  async $queryRaw(_strings: TemplateStringsArray, ..._values: unknown[]): Promise<unknown[]> {
    return [];
  }

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }

  readonly userProfile = {
    findUnique: async (args: {
      where: { userId: string };
      include?: { user?: { select?: { birthDate?: boolean; consents?: unknown } } };
    }) => {
      const profile = this.profiles.get(args.where.userId);
      if (!profile) return null;
      const user = this.users.get(profile.userId);
      if (!user) return null;
      const activeFaithConsents = this.consents.filter(
        (c) =>
          c.userId === profile.userId &&
          c.consentType === 'SENSITIVE_DATA_FAITH_AND_VALUES' &&
          c.revokedAt === null,
      );
      return {
        ...profile,
        user: {
          birthDate: user.birthDate,
          consents: activeFaithConsents.slice(0, 1).map((c) => ({ id: c.id })),
        },
      };
    },
    findMany: async (args: { where: { userId: { in: string[] } } }) => {
      const ids = new Set(args.where.userId.in);
      const results = [];
      for (const id of ids) {
        const row = await this.userProfile.findUnique({ where: { userId: id } });
        if (row) results.push(row);
      }
      return results;
    },
  };

  readonly userConsent = {
    findMany: async (args: {
      where: { userId?: { in: string[] }; consentType?: ConsentType; revokedAt?: null };
    }) => {
      const ids = args.where.userId?.in ? new Set(args.where.userId.in) : null;
      return this.consents.filter(
        (c) =>
          (!ids || ids.has(c.userId)) &&
          (!args.where.consentType || c.consentType === args.where.consentType) &&
          (args.where.revokedAt === undefined || c.revokedAt === args.where.revokedAt),
      );
    },
  };

  readonly match = {
    findUnique: async (args: { where: { id: string } }) => {
      return this.matches.get(args.where.id) ?? null;
    },
  };

  readonly question = {
    findMany: async (args: {
      where: {
        status?: QuestionStatus;
        duoJourneyId?: string | null;
        tierNumber: number | { in: number[] };
      };
    }) => {
      const tierSet =
        typeof args.where.tierNumber === 'number'
          ? new Set([args.where.tierNumber])
          : new Set(args.where.tierNumber.in);
      return Array.from(this.questions.values())
        .filter((q) => {
          if (args.where.status && q.status !== args.where.status) return false;
          if (args.where.duoJourneyId !== undefined && (q.duoJourneyId ?? null) !== args.where.duoJourneyId) {
            return false;
          }
          return tierSet.has(q.tierNumber);
        })
        .sort((a, b) => a.tierNumber - b.tierNumber || a.code.localeCompare(b.code));
    },
  };

  readonly duoJourney = {
    findUnique: async (args: {
      where: { id?: string; matchId?: string };
      include?: { tiers?: { orderBy?: { tierNumber: 'asc' | 'desc' } } };
    }) => {
      let journey: MockDuoJourneyRecord | undefined;
      if (args.where.id) {
        journey = this.duoJourneys.get(args.where.id);
      } else if (args.where.matchId) {
        journey = Array.from(this.duoJourneys.values()).find(
          (j) => j.matchId === args.where.matchId,
        );
      }
      if (!journey) return null;
      if (!args.include?.tiers) {
        return { ...journey };
      }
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
      where: { OR: Array<{ participantAId?: string; participantBId?: string }> };
      skip?: number;
      take?: number;
    }) => {
      const filtered = this.filterJourneys(args.where.OR).sort(
        (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
      );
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
              create: Array<{
                id: string;
                questionId: string;
                orderIndex: number;
              }>;
            };
          }>;
        };
      };
    }) => {
      const now = args.data.startedAt;
      const journey: MockDuoJourneyRecord = {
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
        updatedAt: now,
      };
      this.duoJourneys.set(journey.id, journey);

      for (const tier of args.data.tiers.create) {
        const tierRecord: MockJourneyTierProgressRecord = {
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
  };

  readonly journeyTierProgress = {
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
      where: { journeyId_tierNumber: { journeyId: string; tierNumber: number } };
      include?: unknown;
    }) => {
      const { journeyId, tierNumber } = args.where.journeyId_tierNumber;
      const tier = Array.from(this.tierProgresses.values()).find(
        (t) => t.journeyId === journeyId && t.tierNumber === tierNumber,
      );
      if (!tier) return null;

      const summary = Array.from(this.tierSummaries.values()).find(
        (s) => s.tierProgressId === tier.id,
      );

      const questions = Array.from(this.journeyQuestions.values())
        .filter((jq) => jq.tierProgressId === tier.id)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((jq) => ({
          ...jq,
          question: this.questions.get(jq.questionId)!,
        }));

      return {
        ...tier,
        _count: { questions: questions.length },
        summary: summary ? { status: summary.status } : null,
        questions,
      };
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
    }) => {
      return this.journeyAnswers
        .filter((a) => {
          if (args.where.journeyId && a.journeyId !== args.where.journeyId) {
            return false;
          }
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
        })
        .map((a) => {
          if (!args.select) {
            return { ...a };
          }
          const projected: Record<string, unknown> = {};
          for (const [key, enabled] of Object.entries(args.select)) {
            if (enabled) {
              projected[key] = a[key as keyof MockJourneyAnswerRecord];
            }
          }
          return projected;
        });
    },
  };

  private filterJourneys(
    orClauses: Array<{ participantAId?: string; participantBId?: string }>,
  ): MockDuoJourneyRecord[] {
    return Array.from(this.duoJourneys.values()).filter((j) =>
      orClauses.some(
        (clause) =>
          (clause.participantAId && j.participantAId === clause.participantAId) ||
          (clause.participantBId && j.participantBId === clause.participantBId),
      ),
    );
  }
}
