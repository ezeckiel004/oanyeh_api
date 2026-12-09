import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { MatchRealtimeContext } from '../../domain/entities/chat-types';
import { IChatMatchContextReader } from '../../domain/ports/chat-match-context-reader.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

export class PrismaChatMatchContextReader implements IChatMatchContextReader {
  constructor(private readonly prisma: PrismaService) {}

  async findMatchRealtimeContext(rawMatchId: string): Promise<MatchRealtimeContext | null> {
    const matchId = normalizeUuid(rawMatchId);

    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        conversation: { select: { id: true } },
        journey: { select: { id: true } },
        userLow: {
          select: {
            id: true,
            profile: {
              select: {
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
        userHigh: {
          select: {
            id: true,
            profile: {
              select: {
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    if (!match) {
      return null;
    }

    return {
      matchId: match.id,
      conversationId: match.conversation?.id ?? null,
      journeyId: match.journey?.id ?? null,
      userLowId: match.userLowId,
      userHighId: match.userHighId,
      effectiveMode: match.effectiveMode,
      matchedAt: match.matchedAt,
      partnerLow: {
        userId: match.userLow.id,
        displayName: match.userLow.profile?.displayName ?? 'Utilisateur',
        avatarUrl: match.userLow.profile?.avatarUrl ?? null,
      },
      partnerHigh: {
        userId: match.userHigh.id,
        displayName: match.userHigh.profile?.displayName ?? 'Utilisateur',
        avatarUrl: match.userHigh.profile?.avatarUrl ?? null,
      },
    };
  }

  async findConversationIdByMatchId(rawMatchId: string): Promise<string | null> {
    const matchId = normalizeUuid(rawMatchId);
    const conv = await this.prisma.conversation.findUnique({
      where: { matchId },
      select: { id: true },
    });
    return conv?.id ?? null;
  }
}
