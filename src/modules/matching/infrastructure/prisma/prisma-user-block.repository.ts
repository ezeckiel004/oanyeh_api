import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { ClosedBlockRelationsResult, UserBlockRecord } from '../../domain/entities/matching-types';
import {
  CreateUserBlockData,
  IUserBlockRepository,
} from '../../domain/ports/user-block.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaUserBlockRepository implements IUserBlockRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async isBlockedEitherWay(userAId: string, userBId: string): Promise<boolean> {
    const found = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerUserId: userAId, blockedUserId: userBId },
          { blockerUserId: userBId, blockedUserId: userAId },
        ],
      },
      select: { id: true },
    });
    return Boolean(found);
  }

  async findBidirectionalBlockedUserIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.userBlock.findMany({
      where: {
        OR: [{ blockerUserId: userId }, { blockedUserId: userId }],
      },
      select: {
        blockerUserId: true,
        blockedUserId: true,
      },
    });

    const result = new Set<string>();
    for (const row of rows) {
      if (row.blockerUserId === userId) {
        result.add(row.blockedUserId);
      } else {
        result.add(row.blockerUserId);
      }
    }
    return Array.from(result);
  }

  async findBlockedUsersByBlocker(blockerUserId: string): Promise<UserBlockRecord[]> {
    const rows = await this.prisma.userBlock.findMany({
      where: { blockerUserId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        blocked: {
          select: {
            profile: {
              select: {
                displayName: true,
              },
            },
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      blockerUserId: row.blockerUserId,
      blockedUserId: row.blockedUserId,
      createdAt: row.createdAt,
      blockedDisplayName: row.blocked.profile?.displayName ?? 'Utilisateur',
    }));
  }

  async findBlock(blockerUserId: string, blockedUserId: string): Promise<UserBlockRecord | null> {
    const row = await this.prisma.userBlock.findUnique({
      where: {
        blockerUserId_blockedUserId: {
          blockerUserId,
          blockedUserId,
        },
      },
    });

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      blockerUserId: row.blockerUserId,
      blockedUserId: row.blockedUserId,
      createdAt: row.createdAt,
    };
  }

  async createBlockAndCloseRelations(data: CreateUserBlockData): Promise<{
    block: UserBlockRecord;
    closedRelations: ClosedBlockRelationsResult;
  }> {
    const created = await this.prisma.userBlock.create({
      data: {
        id: data.id,
        blockerUserId: data.blockerUserId,
        blockedUserId: data.blockedUserId,
        createdAt: data.createdAt,
      },
    });

    const [userLowId, userHighId] =
      data.blockerUserId < data.blockedUserId
        ? [data.blockerUserId, data.blockedUserId]
        : [data.blockedUserId, data.blockerUserId];

    const activeMatches = await this.prisma.match.findMany({
      where: {
        userLowId,
        userHighId,
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    const affectedMatchIds = activeMatches.map((m) => m.id);
    if (affectedMatchIds.length > 0) {
      await this.prisma.match.updateMany({
        where: {
          id: { in: affectedMatchIds },
          status: 'ACTIVE',
        },
        data: {
          status: 'BLOCKED',
          closedAt: data.createdAt,
          closedById: data.blockerUserId,
        },
      });
    }

    const openJourneys = await this.prisma.duoJourney.findMany({
      where: {
        OR: [
          { participantAId: data.blockerUserId, participantBId: data.blockedUserId },
          { participantAId: data.blockedUserId, participantBId: data.blockerUserId },
        ],
        status: { in: ['ACTIVE', 'COMPLETED'] },
      },
      select: { id: true },
    });
    const affectedJourneyIds = openJourneys.map((j) => j.id);
    if (affectedJourneyIds.length > 0) {
      await this.prisma.duoJourney.updateMany({
        where: { id: { in: affectedJourneyIds } },
        data: { status: 'BLOCKED' },
      });
    }

    const openConversations = await this.prisma.conversation.findMany({
      where: {
        OR: [
          { participantAId: data.blockerUserId, participantBId: data.blockedUserId },
          { participantAId: data.blockedUserId, participantBId: data.blockerUserId },
        ],
        isReadOnly: false,
      },
      select: { id: true },
    });
    const affectedConversationIds = openConversations.map((c) => c.id);
    if (affectedConversationIds.length > 0) {
      await this.prisma.conversation.updateMany({
        where: { id: { in: affectedConversationIds } },
        data: { isReadOnly: true },
      });
    }

    return {
      block: {
        id: created.id,
        blockerUserId: created.blockerUserId,
        blockedUserId: created.blockedUserId,
        createdAt: created.createdAt,
      },
      closedRelations: {
        affectedMatchIds,
        affectedJourneyIds,
        affectedConversationIds,
      },
    };
  }

  async deleteBlock(blockerUserId: string, blockedUserId: string): Promise<boolean> {
    const result = await this.prisma.userBlock.deleteMany({
      where: {
        blockerUserId,
        blockedUserId,
      },
    });
    return result.count > 0;
  }
}
