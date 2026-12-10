import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AccountStatus,
  BlockRelationsResult,
  ReportContextType,
  ReportRecord,
  ReportTargetContext,
} from '../../domain/entities/safety.types';
import {
  CreateReportData,
  ISafetyReportRepository,
} from '../../domain/ports/safety-report.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaSafetyReportRepository implements ISafetyReportRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findUserStatus(userId: string): Promise<AccountStatus | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });
    return user?.status ?? null;
  }

  async findTargetContext(
    contextType: Exclude<ReportContextType, 'PROFILE'>,
    contextId: string,
  ): Promise<ReportTargetContext | null> {
    if (contextType === 'CHAT_MESSAGE') {
      const msg = await this.prisma.message.findUnique({
        where: { id: contextId },
        select: {
          id: true,
          senderId: true,
          conversation: {
            select: {
              participantAId: true,
              participantBId: true,
            },
          },
        },
      });
      if (!msg || !msg.senderId) {
        return null;
      }
      return {
        kind: 'CHAT_MESSAGE',
        messageId: msg.id,
        senderId: msg.senderId,
        participantAId: msg.conversation.participantAId,
        participantBId: msg.conversation.participantBId,
      };
    }

    const answer = await this.prisma.journeyAnswer.findUnique({
      where: { id: contextId },
      select: {
        id: true,
        authorUserId: true,
        tierProgress: {
          select: {
            status: true,
          },
        },
        journey: {
          select: {
            participantAId: true,
            participantBId: true,
          },
        },
      },
    });
    if (!answer) {
      return null;
    }
    return {
      kind: 'JOURNEY_ANSWER',
      answerId: answer.id,
      authorUserId: answer.authorUserId,
      tierStatus: answer.tierProgress.status,
      participantAId: answer.journey.participantAId,
      participantBId: answer.journey.participantBId,
    };
  }

  async createReport(data: CreateReportData): Promise<ReportRecord> {
    const created = await this.prisma.report.create({
      data: {
        id: data.id,
        reporterId: data.reporterId,
        reportedUserId: data.reportedUserId,
        contextType: data.contextType,
        contextId: data.contextId,
        reason: data.reason,
        details: data.details,
        status: 'OPEN',
        createdAt: data.createdAt,
      },
    });

    return {
      id: created.id,
      reporterId: created.reporterId,
      reportedUserId: created.reportedUserId,
      contextType: created.contextType,
      contextId: created.contextId,
      reason: created.reason,
      details: created.details,
      status: created.status,
      createdAt: created.createdAt,
    };
  }

  async ensureBlockAndCloseRelations(
    blockerUserId: string,
    blockedUserId: string,
    now: Date,
  ): Promise<BlockRelationsResult> {
    await this.prisma.userBlock.upsert({
      where: {
        blockerUserId_blockedUserId: {
          blockerUserId,
          blockedUserId,
        },
      },
      create: {
        blockerUserId,
        blockedUserId,
        createdAt: now,
      },
      update: {},
    });

    const [userLowId, userHighId] =
      blockerUserId < blockedUserId
        ? [blockerUserId, blockedUserId]
        : [blockedUserId, blockerUserId];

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
          closedAt: now,
          closedById: blockerUserId,
        },
      });
    }

    const openJourneys = await this.prisma.duoJourney.findMany({
      where: {
        OR: [
          { participantAId: blockerUserId, participantBId: blockedUserId },
          { participantAId: blockedUserId, participantBId: blockerUserId },
        ],
        status: { in: ['ACTIVE', 'COMPLETED'] },
      },
      select: { id: true },
    });
    const affectedJourneyIds = openJourneys.map((j) => j.id);
    if (affectedJourneyIds.length > 0) {
      await this.prisma.duoJourney.updateMany({
        where: {
          id: { in: affectedJourneyIds },
        },
        data: {
          status: 'BLOCKED',
        },
      });
    }

    const openConversations = await this.prisma.conversation.findMany({
      where: {
        OR: [
          { participantAId: blockerUserId, participantBId: blockedUserId },
          { participantAId: blockedUserId, participantBId: blockerUserId },
        ],
        isReadOnly: false,
      },
      select: { id: true },
    });
    const affectedConversationIds = openConversations.map((c) => c.id);
    if (affectedConversationIds.length > 0) {
      await this.prisma.conversation.updateMany({
        where: {
          id: { in: affectedConversationIds },
        },
        data: {
          isReadOnly: true,
        },
      });
    }

    return {
      affectedMatchIds,
      affectedJourneyIds,
      affectedConversationIds,
    };
  }
}
