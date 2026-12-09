import {
  ConsentType,
  FaithPreference,
  JourneyStatus,
  QuestionCategory,
  QuestionType,
  SummarySource,
  SummaryStatus,
  TierStatus,
} from '@prisma/client';

export interface MockSummaryJourney {
  id: string;
  matchId: string;
  participantAId: string;
  participantBId: string;
  faithMode: FaithPreference;
  status: JourneyStatus;
  currentTierNumber: number;
  totalTiers: number;
}

export interface MockSummaryTierProgress {
  id: string;
  journeyId: string;
  tierNumber: number;
  status: TierStatus;
  questionsCount: number;
  unlockedAt: Date | null;
  completedAt: Date | null;
}

export interface MockQuestionOption {
  id: string;
  variantId: string;
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface MockQuestionVariant {
  id: string;
  questionId: string;
  faithMode: FaithPreference;
  promptText: string;
  options: MockQuestionOption[];
}

export interface MockQuestion {
  id: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  variants: MockQuestionVariant[];
}

export interface MockJourneyQuestion {
  id: string;
  tierProgressId: string;
  questionId: string;
  orderIndex: number;
}

export interface MockJourneyAnswer {
  id: string;
  journeyId: string;
  tierProgressId: string;
  journeyQuestionId: string;
  authorUserId: string;
  selectedOptionKey: string | null;
  textResponse: string | null;
  submittedAt: Date;
}

export interface MockTierSummary {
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

export interface MockUserConsent {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export class InMemorySummaryPrismaMock {
  readonly duoJourneys = new Map<string, MockSummaryJourney>();
  readonly tierProgresses = new Map<string, MockSummaryTierProgress>();
  readonly questions = new Map<string, MockQuestion>();
  readonly journeyQuestions = new Map<string, MockJourneyQuestion>();
  readonly journeyAnswers = new Map<string, MockJourneyAnswer>();
  readonly tierSummaries = new Map<string, MockTierSummary>();
  readonly userConsents: MockUserConsent[] = [];

  reset(): void {
    this.duoJourneys.clear();
    this.tierProgresses.clear();
    this.questions.clear();
    this.journeyQuestions.clear();
    this.journeyAnswers.clear();
    this.tierSummaries.clear();
    this.userConsents.length = 0;
  }

  ping = jest.fn().mockResolvedValue(true);
  onModuleInit = jest.fn();
  onModuleDestroy = jest.fn();

  duoJourney = {
    findUnique: async (args: { where: { id: string } }) => {
      return this.duoJourneys.get(args.where.id) ?? null;
    },
  };

  journeyTierProgress = {
    findUnique: async (args: {
      where: { journeyId_tierNumber?: { journeyId: string; tierNumber: number }; id?: string };
      include?: {
        summary?: boolean;
        questions?: unknown;
      };
    }) => {
      let tier: MockSummaryTierProgress | undefined;
      if (args.where.id) {
        tier = this.tierProgresses.get(args.where.id);
      } else if (args.where.journeyId_tierNumber) {
        const { journeyId, tierNumber } = args.where.journeyId_tierNumber;
        tier = Array.from(this.tierProgresses.values()).find(
          (item) => item.journeyId === journeyId && item.tierNumber === tierNumber,
        );
      }
      if (!tier) {
        return null;
      }

      const result: Record<string, unknown> = { ...tier };
      if (args.include?.summary) {
        result.summary =
          Array.from(this.tierSummaries.values()).find((s) => s.tierProgressId === tier!.id) ??
          null;
      }
      if (args.include?.questions) {
        result.questions = Array.from(this.journeyQuestions.values())
          .filter((jq) => jq.tierProgressId === tier!.id)
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((jq) => ({
            ...jq,
            question: this.questions.get(jq.questionId),
          }));
      }
      return result;
    },
  };

  journeyAnswer = {
    findMany: async (args: { where: { tierProgressId: string } }) => {
      return Array.from(this.journeyAnswers.values()).filter(
        (answer) => answer.tierProgressId === args.where.tierProgressId,
      );
    },
  };

  userConsent = {
    findMany: async (args: {
      where: {
        userId: { in: string[] };
        consentType: ConsentType;
        revokedAt: null;
      };
    }) => {
      return this.userConsents.filter(
        (consent) =>
          args.where.userId.in.includes(consent.userId) &&
          consent.consentType === args.where.consentType &&
          consent.revokedAt === null,
      );
    },
  };

  tierSummary = {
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
        (item) => item.tierProgressId === args.where.tierProgressId,
      );
      const now = new Date();
      if (existing) {
        const updated: MockTierSummary = {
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
        return updated;
      }

      const created: MockTierSummary = {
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
      return created;
    },
  };
}
