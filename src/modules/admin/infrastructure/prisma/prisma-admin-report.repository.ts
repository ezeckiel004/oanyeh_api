import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AccountStatus,
  AdminModerationLogRecord,
  AdminReportDetailRecord,
  AdminReportRecord,
} from '../../domain/entities/admin.types';
import {
  CreateModerationLogData,
  IAdminReportRepository,
  ListReportsFilter,
  ListReportsResult,
  UpdateReportResolutionData,
} from '../../domain/ports/admin-report.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaAdminReportRepository implements IAdminReportRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async list(filter: ListReportsFilter): Promise<ListReportsResult> {
    const where: Prisma.ReportWhereInput =
      filter.status !== undefined ? { status: filter.status } : {};

    const [rows, total] = await Promise.all([
      this.prisma.report.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.report.count({ where }),
    ]);

    return {
      items: rows.map((row) => mapReportRecord(row)),
      total,
    };
  }

  async findById(reportId: string): Promise<AdminReportRecord | null> {
    const row = await this.prisma.report.findUnique({
      where: { id: reportId },
    });
    return row ? mapReportRecord(row) : null;
  }

  async findDetailById(reportId: string): Promise<AdminReportDetailRecord | null> {
    const row = await this.prisma.report.findUnique({
      where: { id: reportId },
    });
    if (!row) {
      return null;
    }

    const reportedSnippet = await this.resolveReportedSnippet(
      row.contextType,
      row.contextId,
      row.reportedUserId,
    );

    return {
      ...mapReportRecord(row),
      reportedSnippet,
    };
  }

  async findUserStatus(userId: string): Promise<AccountStatus | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });
    return user?.status ?? null;
  }

  async updateReportResolution(data: UpdateReportResolutionData): Promise<boolean> {
    const result = await this.prisma.report.updateMany({
      where: {
        id: data.reportId,
        status: { in: ['OPEN', 'IN_REVIEW'] },
      },
      data: {
        status: data.status,
        moderationAction: data.moderationAction,
        moderatorNote: data.moderatorNote,
        reviewedById: data.reviewedById,
        resolvedAt: data.resolvedAt,
      },
    });
    return result.count === 1;
  }

  async createModerationLog(data: CreateModerationLogData): Promise<AdminModerationLogRecord> {
    const created = await this.prisma.moderationLog.create({
      data: {
        id: data.id,
        reportId: data.reportId,
        actorId: data.actorId,
        targetUserId: data.targetUserId,
        action: data.action,
        reasonCode: data.reasonCode,
        createdAt: data.createdAt,
      },
    });

    return {
      id: created.id,
      reportId: created.reportId,
      actorId: created.actorId,
      targetUserId: created.targetUserId,
      action: created.action,
      reasonCode: created.reasonCode,
      createdAt: created.createdAt,
    };
  }

  async applyAccountSanction(params: {
    targetUserId: string;
    actorId: string;
    status: 'SUSPENDED' | 'BANNED';
    suspendedUntil: Date | null;
    now: Date;
    closeActiveRelations: boolean;
  }): Promise<void> {
    await this.prisma.user.update({
      where: { id: params.targetUserId },
      data: {
        status: params.status,
        suspendedUntil: params.suspendedUntil,
      },
    });

    await this.prisma.userProfile.updateMany({
      where: { userId: params.targetUserId },
      data: { isDiscoverable: false },
    });

    await this.prisma.refreshToken.updateMany({
      where: {
        userId: params.targetUserId,
        revokedAt: null,
      },
      data: {
        revokedAt: params.now,
      },
    });

    if (params.closeActiveRelations) {
      await this.prisma.match.updateMany({
        where: {
          OR: [{ userLowId: params.targetUserId }, { userHighId: params.targetUserId }],
          status: 'ACTIVE',
        },
        data: {
          status: 'BLOCKED',
          closedAt: params.now,
          closedById: params.actorId,
        },
      });

      await this.prisma.duoJourney.updateMany({
        where: {
          OR: [{ participantAId: params.targetUserId }, { participantBId: params.targetUserId }],
          status: { in: ['ACTIVE', 'COMPLETED'] },
        },
        data: {
          status: 'BLOCKED',
        },
      });

      await this.prisma.conversation.updateMany({
        where: {
          OR: [{ participantAId: params.targetUserId }, { participantBId: params.targetUserId }],
          isReadOnly: false,
        },
        data: {
          isReadOnly: true,
        },
      });
    }
  }

  /**
   * R1 invariant: Returns ONLY the explicitly reported context snippet.
   * For JOURNEY_ANSWER, verifies the tier is COMPLETED and never reads any other answers.
   */
  private async resolveReportedSnippet(
    contextType: AdminReportRecord['contextType'],
    contextId: string | null,
    reportedUserId: string,
  ): Promise<string | null> {
    if (contextType === 'PROFILE') {
      const profile = await this.prisma.userProfile.findUnique({
        where: { userId: reportedUserId },
        select: { displayName: true, bio: true },
      });
      if (!profile) {
        return null;
      }
      return profile.bio ? `${profile.displayName} : ${profile.bio}` : profile.displayName;
    }

    if (!contextId) {
      return null;
    }

    if (contextType === 'CHAT_MESSAGE') {
      const message = await this.prisma.message.findUnique({
        where: { id: contextId },
        select: { body: true },
      });
      return message?.body ?? null;
    }

    const answer = await this.prisma.journeyAnswer.findUnique({
      where: { id: contextId },
      select: {
        selectedOptionKey: true,
        textResponse: true,
        tierProgress: {
          select: { status: true },
        },
      },
    });
    if (!answer || answer.tierProgress.status !== 'COMPLETED') {
      return null;
    }

    if (answer.selectedOptionKey && answer.textResponse) {
      return `[${answer.selectedOptionKey}] ${answer.textResponse}`;
    }
    return answer.textResponse ?? answer.selectedOptionKey ?? null;
  }
}

function mapReportRecord(row: Prisma.ReportGetPayload<Record<string, never>>): AdminReportRecord {
  return {
    id: row.id,
    reporterId: row.reporterId,
    reportedUserId: row.reportedUserId,
    contextType: row.contextType,
    contextId: row.contextId,
    reason: row.reason,
    details: row.details,
    status: row.status,
    moderationAction: row.moderationAction,
    moderatorNote: row.moderatorNote,
    reviewedById: row.reviewedById,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
  };
}
