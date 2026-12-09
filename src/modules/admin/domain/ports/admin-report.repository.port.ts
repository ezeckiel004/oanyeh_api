import {
  AccountStatus,
  AdminModerationLogRecord,
  AdminReportDetailRecord,
  AdminReportRecord,
  ModerationAction,
  ReportStatus,
} from '../entities/admin.types';

export interface ListReportsFilter {
  page: number;
  limit: number;
  status?: ReportStatus;
}

export interface ListReportsResult {
  items: AdminReportRecord[];
  total: number;
}

export interface UpdateReportResolutionData {
  reportId: string;
  status: ReportStatus;
  moderationAction: ModerationAction;
  moderatorNote: string | null;
  reviewedById: string;
  resolvedAt: Date | null;
}

export interface CreateModerationLogData {
  id: string;
  reportId: string;
  actorId: string;
  targetUserId: string;
  action: ModerationAction;
  reasonCode: string;
  createdAt: Date;
}

export interface IAdminReportRepository {
  list(filter: ListReportsFilter): Promise<ListReportsResult>;
  findById(reportId: string): Promise<AdminReportRecord | null>;
  findDetailById(reportId: string): Promise<AdminReportDetailRecord | null>;
  findUserStatus(userId: string): Promise<AccountStatus | null>;
  updateReportResolution(data: UpdateReportResolutionData): Promise<AdminReportRecord>;
  createModerationLog(data: CreateModerationLogData): Promise<AdminModerationLogRecord>;
  applyAccountSanction(params: {
    targetUserId: string;
    actorId: string;
    status: 'SUSPENDED' | 'BANNED';
    suspendedUntil: Date | null;
    now: Date;
    closeActiveRelations: boolean;
  }): Promise<void>;
}
