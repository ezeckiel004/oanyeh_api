import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  ChatAiContextData,
  ChatAiMessageSample,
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
        match: {
          include: {
            journey: {
              include: {
                tiers: {
                  where: { status: 'COMPLETED' },
                  select: { tierNumber: true },
                },
                summaries: {
                  where: {
                    status: 'READY',
                    tierProgress: { status: 'COMPLETED' },
                  },
                  orderBy: { tierNumber: 'desc' },
                  take: 5,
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
    for (let i = conversation.messages.length - 1; i >= 0; i -= 1) {
      // conversation.messages is ordered desc (newest at index 0); walk from index 0 forward
    }
    for (const msg of conversation.messages) {
      if (msg.senderType === 'AI_COMPANION' || msg.senderId === null) {
        break;
      }
      humanMessagesSinceLastAi += 1;
    }

    const journey = conversation.match.journey;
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

    return {
      conversationId: conversation.id,
      matchId: conversation.matchId,
      participantAId: conversation.participantAId,
      participantBId: conversation.participantBId,
      mode: conversation.match.effectiveMode,
      isReadOnly: conversation.isReadOnly,
      isBlockedOrClosed: conversation.match.status !== 'ACTIVE' || Boolean(block),
      aiCompanionEnabled: conversation.aiCompanionEnabled,
      lastAiMessageAt: conversation.lastAiMessageAt,
      humanMessagesSinceLastAi,
      totalMessagesCount: conversation._count.messages,
      bothConsentedToAi,
      completedTiersCount: journey?.tiers.length ?? 0,
      totalTiers: journey?.totalTiers ?? 30,
      completedSummaries,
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
