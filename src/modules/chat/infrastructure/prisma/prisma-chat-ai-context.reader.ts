import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  ChatAiContextData,
  ChatAiMessageSample,
  ChatAiTierHighlight,
  IChatAiContextReader,
} from '../../domain/ports/chat-ai-context-reader.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

export class PrismaChatAiContextReader implements IChatAiContextReader {
  constructor(private readonly prisma: PrismaService) {}

  async findAiContext(rawConversationId: string): Promise<ChatAiContextData | null> {
    const conversationId = normalizeUuid(rawConversationId);

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participantA: {
          select: {
            profile: {
              select: { displayName: true },
            },
          },
        },
        participantB: {
          select: {
            profile: {
              select: { displayName: true },
            },
          },
        },
        match: {
          include: {
            journey: {
              include: {
                // R1 invariant: ONLY COMPLETED tiers are loaded (never IN_PROGRESS or LOCKED).
                tiers: {
                  where: { status: 'COMPLETED' },
                  orderBy: { tierNumber: 'asc' },
                  include: {
                    questions: {
                      orderBy: { orderIndex: 'asc' },
                      include: {
                        question: {
                          include: {
                            variants: {
                              include: {
                                options: true,
                              },
                            },
                          },
                        },
                        answers: {
                          select: {
                            authorUserId: true,
                            selectedOptionKey: true,
                            textResponse: true,
                          },
                        },
                      },
                    },
                  },
                },
                summaries: {
                  where: {
                    status: 'READY',
                    tierProgress: { status: 'COMPLETED' },
                  },
                  orderBy: { tierNumber: 'asc' },
                },
              },
            },
          },
        },
        messages: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 15,
        },
        _count: {
          select: { messages: true },
        },
      },
    });

    if (!conversation) {
      return null;
    }

    const [block, consentRows] = await Promise.all([
      this.prisma.userBlock.findFirst({
        where: {
          OR: [
            {
              blockerUserId: conversation.participantAId,
              blockedUserId: conversation.participantBId,
            },
            {
              blockerUserId: conversation.participantBId,
              blockedUserId: conversation.participantAId,
            },
          ],
        },
        select: { id: true },
      }),
      this.prisma.userConsent.findMany({
        where: {
          userId: { in: [conversation.participantAId, conversation.participantBId] },
          consentType: 'AI_SUMMARY_PROCESSING',
          revokedAt: null,
        },
        select: { userId: true },
      }),
    ]);

    const consentedIds = new Set(consentRows.map((row) => normalizeUuid(row.userId)));
    const bothConsentedToAi =
      consentedIds.has(normalizeUuid(conversation.participantAId)) &&
      consentedIds.has(normalizeUuid(conversation.participantBId));

    const chronologicalMessages = [...conversation.messages].reverse();
    const recentMessages: ChatAiMessageSample[] = chronologicalMessages.map((msg) => ({
      senderRole:
        msg.senderType === 'AI_COMPANION' || msg.senderId === null
          ? 'AI_COMPANION'
          : normalizeUuid(msg.senderId) === normalizeUuid(conversation.participantAId)
            ? 'PARTICIPANT_A'
            : 'PARTICIPANT_B',
      body: msg.body,
      createdAt: msg.createdAt,
    }));

    let humanMessagesSinceLastAi = 0;
    for (const msg of conversation.messages) {
      if (msg.senderType === 'AI_COMPANION' || msg.senderId === null) {
        break;
      }
      humanMessagesSinceLastAi += 1;
    }

    const journey = conversation.match.journey;
    const completedTiers = (journey?.tiers ?? []).filter((tier) => {
      const status = (tier as { status?: string }).status;
      return status === undefined || status === 'COMPLETED';
    });
    const completedSummaries = (journey?.summaries ?? [])
      .slice()
      .sort((a, b) => a.tierNumber - b.tierNumber)
      .map((sum) => ({
        tierNumber: sum.tierNumber,
        headline: sum.headline,
        summaryText: sum.summaryText,
        sharedPoints: [...sum.sharedPoints],
        topicsToExplore: [...sum.topicsToExplore],
        convergencePercentage: sum.convergencePercentage,
      }));

    const convWithProfiles = conversation as typeof conversation & {
      participantA?: { profile?: { displayName?: string | null } | null } | null;
      participantB?: { profile?: { displayName?: string | null } | null } | null;
    };
    const participantADisplayName = sanitizeDisplayName(
      convWithProfiles.participantA?.profile?.displayName,
    );
    const participantBDisplayName = sanitizeDisplayName(
      convWithProfiles.participantB?.profile?.displayName,
    );

    const allCompletedTierHistory = extractAllCompletedTierHistory(
      completedTiers,
      journey?.faithMode,
      conversation.participantAId,
      conversation.participantBId,
    );
    const highestCompletedTierNumber =
      completedTiers.length > 0
        ? Math.max(...completedTiers.map((tier) => tier.tierNumber))
        : null;
    const latestCompletedTierHighlights =
      highestCompletedTierNumber === null
        ? []
        : allCompletedTierHistory.filter(
            (item) => item.tierNumber === highestCompletedTierNumber,
          );

    return {
      conversationId: conversation.id,
      matchId: conversation.matchId,
      participantAId: conversation.participantAId,
      participantBId: conversation.participantBId,
      participantADisplayName,
      participantBDisplayName,
      mode: conversation.match.effectiveMode,
      isReadOnly: conversation.isReadOnly,
      isBlockedOrClosed: conversation.match.status !== 'ACTIVE' || Boolean(block),
      aiCompanionEnabled: conversation.aiCompanionEnabled,
      lastAiMessageAt: conversation.lastAiMessageAt,
      humanMessagesSinceLastAi,
      totalMessagesCount: conversation._count.messages,
      bothConsentedToAi,
      completedTiersCount: completedTiers.length,
      totalTiers: journey?.totalTiers ?? 30,
      completedSummaries,
      latestCompletedTierHighlights,
      allCompletedTierHistory,
      recentMessages,
    };
  }

  async findConversationIdByJourneyId(rawJourneyId: string): Promise<string | null> {
    const journeyId = normalizeUuid(rawJourneyId);
    const journey = await this.prisma.duoJourney.findUnique({
      where: { id: journeyId },
      select: {
        match: {
          select: {
            conversation: {
              select: { id: true },
            },
          },
        },
      },
    });
    return journey?.match?.conversation?.id ?? null;
  }

  async updateAiCompanionEnabled(rawConversationId: string, enabled: boolean): Promise<void> {
    const conversationId = normalizeUuid(rawConversationId);
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { aiCompanionEnabled: enabled },
    });
  }

  async markAiMessagePosted(rawConversationId: string, at: Date): Promise<void> {
    const conversationId = normalizeUuid(rawConversationId);
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastAiMessageAt: at,
        lastMessageAt: at,
      },
    });
  }
}

interface CompletedTierLike {
  tierNumber: number;
  questions?: Array<{
    question?: {
      variants?: Array<{
        faithMode?: string;
        promptText?: string;
        options?: Array<{ optionKey: string; label: string }>;
      }>;
    };
    answers?: Array<{
      authorUserId: string;
      selectedOptionKey: string | null;
      textResponse: string | null;
    }>;
  }>;
}

function extractAllCompletedTierHistory(
  completedTiers: readonly CompletedTierLike[],
  faithMode: string | undefined,
  participantAId: string,
  participantBId: string,
): ChatAiTierHighlight[] {
  if (completedTiers.length === 0) {
    return [];
  }

  const orderedTiers = [...completedTiers].sort((a, b) => a.tierNumber - b.tierNumber);
  const normA = normalizeUuid(participantAId);
  const normB = normalizeUuid(participantBId);
  const history: ChatAiTierHighlight[] = [];

  for (const tier of orderedTiers) {
    const questions = tier.questions ?? [];
    for (const jq of questions) {
      const variants = jq.question?.variants ?? [];
      const variant = variants.find((v) => v.faithMode === faithMode) ?? variants[0];
      const promptText = typeof variant?.promptText === 'string' ? variant.promptText.trim() : '';
      if (!promptText) {
        continue;
      }

      const optionLabels = new Map((variant?.options ?? []).map((o) => [o.optionKey, o.label]));
      const answers = jq.answers ?? [];
      const ansA = answers.find((a) => normalizeUuid(a.authorUserId) === normA);
      const ansB = answers.find((a) => normalizeUuid(a.authorUserId) === normB);

      const aligned = Boolean(
        ansA?.selectedOptionKey &&
          ansB?.selectedOptionKey &&
          ansA.selectedOptionKey === ansB.selectedOptionKey,
      );

      history.push({
        tierNumber: tier.tierNumber,
        promptText: scrubPii(promptText).slice(0, 240),
        answerA: formatHighlightAnswer(ansA, optionLabels),
        answerB: formatHighlightAnswer(ansB, optionLabels),
        aligned,
      });
    }
  }

  return history;
}

function sanitizeDisplayName(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const cleaned = scrubPii(value).trim();
  return cleaned.length > 0 ? cleaned.slice(0, 40) : null;
}

function formatHighlightAnswer(
  answer: { selectedOptionKey: string | null; textResponse: string | null } | undefined,
  optionLabels: Map<string, string>,
): string {
  if (!answer) {
    return '(non répondu)';
  }
  const parts: string[] = [];
  if (answer.selectedOptionKey) {
    parts.push(optionLabels.get(answer.selectedOptionKey) ?? answer.selectedOptionKey);
  }
  if (answer.textResponse && answer.textResponse.trim().length > 0) {
    parts.push(scrubPii(answer.textResponse.trim()).slice(0, 220));
  }
  return parts.join(' — ') || '(non répondu)';
}

function scrubPii(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, '[numéro]');
}
