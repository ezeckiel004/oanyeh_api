import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { AccountStatusChangedEvent } from '../../../../shared/events/account.events';
import {
  ReportAlreadyFinalizedError,
  ReportNotFoundError,
  TargetUserNotFoundError,
} from '../../domain/errors/admin.errors';
import { ModerationActionPolicy } from '../../domain/policies/moderation-action.policy';
import { QuestionDualVariantPolicy } from '../../domain/policies/question-dual-variant.policy';
import { IAdminUnitOfWork } from '../../domain/ports/admin-unit-of-work.port';
import { AdminReportDetailOutput, ResolveReportInput } from '../dtos/admin.dtos';
import { AdminMapper } from '../mappers/admin.mapper';

export class ResolveReportUseCase {
  constructor(
    private readonly unitOfWork: IAdminUnitOfWork,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: ResolveReportInput): Promise<AdminReportDetailOutput> {
    const reportId = QuestionDualVariantPolicy.normalizeUuid(input.reportId);
    const actorId = QuestionDualVariantPolicy.normalizeUuid(input.actorId);
    const now = this.clock.now();
    const moderationLogId = QuestionDualVariantPolicy.normalizeUuid(this.idGenerator.nextUuid());

    const { detail, targetUserId, newAccountStatus } = await this.unitOfWork.runInTransaction(
      async (ctx) => {
        const report = await ctx.reports.findById(reportId);
        if (!report) {
          throw new ReportNotFoundError(reportId);
        }

        const targetUserStatus = await ctx.reports.findUserStatus(report.reportedUserId);
        if (!targetUserStatus) {
          throw new TargetUserNotFoundError(report.reportedUserId);
        }

        const decision = ModerationActionPolicy.evaluate({
          reportId,
          currentReportStatus: report.status,
          targetUserId: report.reportedUserId,
          targetUserStatus,
          requestedStatus: input.status,
          moderationAction: input.moderationAction,
          moderatorNote: input.moderatorNote,
          suspensionDays: input.suspensionDays,
          now,
        });

        const updated = await ctx.reports.updateReportResolution({
          reportId,
          status: decision.reportStatus,
          moderationAction: decision.moderationAction,
          moderatorNote: decision.moderatorNote,
          reviewedById: actorId,
          resolvedAt: decision.resolvedAt,
        });
        if (!updated) {
          throw new ReportAlreadyFinalizedError(reportId, 'FINALIZED');
        }

        await ctx.reports.createModerationLog({
          id: moderationLogId,
          reportId,
          actorId,
          targetUserId: report.reportedUserId,
          action: decision.moderationAction,
          reasonCode: report.reason,
          createdAt: now,
        });

        if (decision.newAccountStatus !== null) {
          await ctx.reports.applyAccountSanction({
            targetUserId: report.reportedUserId,
            actorId,
            status: decision.newAccountStatus,
            suspendedUntil: decision.suspendedUntil,
            now,
            closeActiveRelations: decision.closeActiveRelations,
          });
        }

        const updatedDetail = await ctx.reports.findDetailById(reportId);
        if (!updatedDetail) {
          throw new ReportNotFoundError(reportId);
        }

        return {
          detail: updatedDetail,
          targetUserId: report.reportedUserId,
          newAccountStatus: decision.newAccountStatus,
        };
      },
    );

    if (newAccountStatus !== null) {
      await this.eventBus.publish(
        new AccountStatusChangedEvent(
          {
            userId: targetUserId,
            status: newAccountStatus,
          },
          undefined,
          now,
        ),
      );
    }

    return AdminMapper.toReportDetail(detail);
  }
}
