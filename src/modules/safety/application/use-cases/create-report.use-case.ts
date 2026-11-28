import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { AccountBlockedEvent } from '../../../../shared/events/account.events';
import { BlockRelationsResult, ReportTargetContext } from '../../domain/entities/safety.types';
import {
  AccountDeletedOrUnavailableError,
  AccountSuspendedForSafetyError,
  ReportedUserNotFoundError,
  SelfReportNotAllowedError,
} from '../../domain/errors/safety.errors';
import { ReportContextPolicy } from '../../domain/policies/report-context.policy';
import { ISafetyReportRepository } from '../../domain/ports/safety-report.repository.port';
import { ISafetyUnitOfWork } from '../../domain/ports/safety-unit-of-work.port';
import { CreateReportInput, CreateReportOutput } from '../dtos/safety.dtos';

export class CreateReportUseCase {
  constructor(
    private readonly reportRepository: ISafetyReportRepository,
    private readonly unitOfWork: ISafetyUnitOfWork,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: CreateReportInput): Promise<CreateReportOutput> {
    const reporterStatus = await this.reportRepository.findUserStatus(input.reporterId);
    if (!reporterStatus) {
      throw new AccountDeletedOrUnavailableError();
    }
    if (
      reporterStatus === 'DELETED' ||
      reporterStatus === 'SUSPENDED' ||
      reporterStatus === 'BANNED'
    ) {
      throw new AccountSuspendedForSafetyError();
    }

    if (input.reporterId === input.reportedUserId) {
      throw new SelfReportNotAllowedError();
    }

    const reportedUserStatus = await this.reportRepository.findUserStatus(input.reportedUserId);
    if (!reportedUserStatus) {
      throw new ReportedUserNotFoundError();
    }

    let targetContext: ReportTargetContext | null = null;
    if (input.contextType !== 'PROFILE' && input.contextId) {
      targetContext = await this.reportRepository.findTargetContext(
        input.contextType,
        input.contextId,
      );
    }

    ReportContextPolicy.assertCanReport({
      reporterId: input.reporterId,
      reportedUserId: input.reportedUserId,
      contextType: input.contextType,
      contextId: input.contextId,
      targetContext,
    });

    const now = this.clock.now();
    const reportId = this.idGenerator.nextUuid();

    const { report, blockResult } = await this.unitOfWork.runInTransaction(async (ctx) => {
      const createdReport = await ctx.reports.createReport({
        id: reportId,
        reporterId: input.reporterId,
        reportedUserId: input.reportedUserId,
        contextType: input.contextType,
        contextId: input.contextId,
        reason: input.reason,
        details: input.details,
        createdAt: now,
      });

      let closedRelations: BlockRelationsResult | null = null;
      if (input.alsoBlock) {
        closedRelations = await ctx.reports.ensureBlockAndCloseRelations(
          input.reporterId,
          input.reportedUserId,
          now,
        );
      }

      return { report: createdReport, blockResult: closedRelations };
    });

    if (blockResult) {
      await this.eventBus.publish(
        new AccountBlockedEvent(
          {
            blockerUserId: input.reporterId,
            blockedUserId: input.reportedUserId,
            affectedMatchIds: blockResult.affectedMatchIds,
            affectedJourneyIds: blockResult.affectedJourneyIds,
            affectedConversationIds: blockResult.affectedConversationIds,
          },
          undefined,
          now,
        ),
      );
    }

    return {
      reportId: report.id,
      status: report.status,
      blocked: input.alsoBlock,
      createdAt: report.createdAt.toISOString(),
    };
  }
}
