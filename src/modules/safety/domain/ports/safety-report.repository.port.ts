import {
  AccountStatus,
  BlockRelationsResult,
  ReportContextType,
  ReportReason,
  ReportRecord,
  ReportTargetContext,
} from '../entities/safety.types';

export interface CreateReportData {
  id: string;
  reporterId: string;
  reportedUserId: string;
  contextType: ReportContextType;
  contextId: string | null;
  reason: ReportReason;
  details: string | null;
  createdAt: Date;
}

export interface ISafetyReportRepository {
  findUserStatus(userId: string): Promise<AccountStatus | null>;
  findTargetContext(
    contextType: Exclude<ReportContextType, 'PROFILE'>,
    contextId: string,
  ): Promise<ReportTargetContext | null>;
  createReport(data: CreateReportData): Promise<ReportRecord>;
  ensureBlockAndCloseRelations(
    blockerUserId: string,
    blockedUserId: string,
    now: Date,
  ): Promise<BlockRelationsResult>;
}
