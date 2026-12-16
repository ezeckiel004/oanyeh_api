import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  ChatPartnerProfileSnapshot,
  ConversationAccessContext,
  ConversationListRow,
  ConversationRecord,
  CoordinatesSnapshot,
  MessageRecord,
} from '../../domain/entities/chat-types';
import { IConversationRepository } from '../../domain/ports/conversation.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaConversationRepository implements IConversationRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findConversationsForUser(
    rawUserId: string,
    page: number,
    limit: number,
  ): Promise<{
    items: ConversationListRow[];
    total: number;
    callerCoordinates: CoordinatesSnapshot | null;
  }> {
    const userId = normalizeUuid(rawUserId);

    const [callerProfile, blockRows] = await Promise.all([
      this.prisma.userProfile.findUnique({
        where: { userId },
        select: { latitude: true, longitude: true },
      }),
      this.prisma.userBlock.findMany({
        where: {
          OR: [{ blockerUserId: userId }, { blockedUserId: userId }],
        },
        select: {
          blockerUserId: true,
          blockedUserId: true,
        },
      }),
    ]);

    const blockedIds = Array.from(
      new Set(
        blockRows.map((row) =>
          row.blockerUserId === userId ? row.blockedUserId : row.blockerUserId,
        ),
      ),
    );

    const where: Prisma.ConversationWhereInput = {
      OR: [{ participantAId: userId }, { participantBId: userId }],
      match: { status: { not: 'BLOCKED' } },
      ...(blockedIds.length > 0
        ? {
            AND: [
              { participantAId: { notIn: blockedIds } },
              { participantBId: { notIn: blockedIds } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.findMany({
        where,
        orderBy: [
          { lastMessageAt: { sort: 'desc', nulls: 'last' } },
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          messages: {
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 1,
          },
          participantA: {
            select: {
              id: true,
              birthDate: true,
              status: true,
              profile: true,
            },
          },
          participantB: {
            select: {
              id: true,
              birthDate: true,
              status: true,
              profile: true,
            },
          },
        },
      }),
    ]);

    const conversationIds = rows.map((row) => row.id);
    const unreadCounts = new Map<string, number>();

    if (conversationIds.length > 0) {
      const unreadMessages = await this.prisma.message.findMany({
        where: {
          conversationId: { in: conversationIds },
          senderType: 'USER',
          senderId: { not: userId },
          readAt: null,
        },
        select: {
          conversationId: true,
        },
      });

      for (const msg of unreadMessages) {
        unreadCounts.set(msg.conversationId, (unreadCounts.get(msg.conversationId) ?? 0) + 1);
      }
    }

    const items: ConversationListRow[] = [];
    for (const row of rows) {
      const partnerUser = row.participantAId === userId ? row.participantB : row.participantA;
      if (!partnerUser.profile) {
        continue;
      }

      const partnerProfile: ChatPartnerProfileSnapshot = {
        userId: partnerUser.id,
        displayName: partnerUser.profile.displayName,
        bio: partnerUser.profile.bio,
        city: partnerUser.profile.city,
        countryCode: partnerUser.profile.countryCode,
        latitude: partnerUser.profile.latitude,
        longitude: partnerUser.profile.longitude,
        avatarUrl: partnerUser.profile.avatarUrl,
        birthDate: partnerUser.birthDate,
        relationshipMode: partnerUser.profile.relationshipMode,
        faithPreference: partnerUser.profile.faithPreference,
        intentions: [...partnerUser.profile.intentions],
        values: [...partnerUser.profile.values],
        accountStatus: partnerUser.status,
      };

      const rawLast = row.messages[0] ?? null;
      const lastMessage: MessageRecord | null = rawLast
        ? {
            id: rawLast.id,
            conversationId: rawLast.conversationId,
            senderId: rawLast.senderId,
            senderType: rawLast.senderType ?? (rawLast.senderId ? 'USER' : 'AI_COMPANION'),
            mediaType: rawLast.mediaType ?? 'TEXT',
            mediaKey: rawLast.mediaKey ?? null,
            mediaUrl: null,
            mediaMimeType: rawLast.mediaMimeType ?? null,
            mediaSizeBytes: rawLast.mediaSizeBytes ?? null,
            mediaDurationMs: rawLast.mediaDurationMs ?? null,
            body: rawLast.body,
            readAt: rawLast.readAt,
            createdAt: rawLast.createdAt,
          }
        : null;

      items.push({
        conversation: this.toConversationRecord(row),
        partnerProfile,
        lastMessage,
        unreadCount: unreadCounts.get(row.id) ?? 0,
      });
    }

    return {
      items,
      total,
      callerCoordinates: callerProfile
        ? {
            latitude: callerProfile.latitude,
            longitude: callerProfile.longitude,
          }
        : null,
    };
  }

  async findAccessContext(rawConversationId: string): Promise<ConversationAccessContext | null> {
    const conversationId = normalizeUuid(rawConversationId);
    const row = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        match: {
          select: { status: true },
        },
        participantA: {
          select: { status: true },
        },
        participantB: {
          select: { status: true },
        },
      },
    });

    if (!row) {
      return null;
    }

    const block = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerUserId: row.participantAId, blockedUserId: row.participantBId },
          { blockerUserId: row.participantBId, blockedUserId: row.participantAId },
        ],
      },
      select: { id: true },
    });

    const partnerAccountStatus =
      row.participantA.status !== 'ACTIVE'
        ? row.participantA.status
        : row.participantB.status !== 'ACTIVE'
          ? row.participantB.status
          : 'ACTIVE';

    return {
      conversation: this.toConversationRecord(row),
      matchStatus: row.match.status,
      isBlockedEitherWay: Boolean(block),
      partnerAccountStatus,
    };
  }

  async updateLastMessageAt(rawConversationId: string, lastMessageAt: Date): Promise<void> {
    const conversationId = normalizeUuid(rawConversationId);
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt },
    });
  }

  private toConversationRecord(row: {
    id: string;
    matchId: string;
    participantAId: string;
    participantBId: string;
    isReadOnly: boolean;
    aiCompanionEnabled?: boolean;
    lastAiMessageAt?: Date | null;
    lastMessageAt: Date | null;
    createdAt: Date;
  }): ConversationRecord {
    return {
      id: row.id,
      matchId: row.matchId,
      participantAId: row.participantAId,
      participantBId: row.participantBId,
      isReadOnly: row.isReadOnly,
      aiCompanionEnabled: row.aiCompanionEnabled ?? true,
      lastAiMessageAt: row.lastAiMessageAt ?? null,
      lastMessageAt: row.lastMessageAt,
      createdAt: row.createdAt,
    };
  }
}
