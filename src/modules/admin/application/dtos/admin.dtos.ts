import { PagePaginationMeta } from '../../../../shared/domain/pagination';
import {
  ModerationAction,
  QuestionCategory,
  QuestionStatus,
  QuestionType,
  QuestionVariantInput,
  ReportContextType,
  ReportReason,
  ReportStatus,
} from '../../domain/entities/admin.types';
import { ResolvableReportStatus } from '../../domain/policies/moderation-action.policy';

export interface ListQuestionsInput {
  page?: number;
  limit?: number;
  tierNumber?: number;
  status?: QuestionStatus;
}

export interface CreateQuestionInput {
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  withFaith: QuestionVariantInput;
  withoutFaith: QuestionVariantInput;
}

export interface UpdateQuestionInput {
  questionId: string;
  tierNumber?: number;
  category?: QuestionCategory;
  questionType?: QuestionType;
  withFaith?: QuestionVariantInput;
  withoutFaith?: QuestionVariantInput;
}

export interface UpdateQuestionStatusInput {
  questionId: string;
  status: QuestionStatus;
}

export interface AdminQuestionOptionOutput {
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface AdminQuestionVariantOutput {
  promptText: string;
  helperText: string | null;
  options: AdminQuestionOptionOutput[];
}

export interface AdminQuestionViewOutput {
  id: string;
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  status: QuestionStatus;
  withFaith: AdminQuestionVariantOutput;
  withoutFaith: AdminQuestionVariantOutput;
  updatedAt: string;
}

export interface AdminQuestionListOutput {
  items: AdminQuestionViewOutput[];
  pagination: PagePaginationMeta;
}

export interface ListReportsInput {
  page?: number;
  limit?: number;
  status?: ReportStatus;
}

export interface GetReportDetailInput {
  reportId: string;
}

export interface ResolveReportInput {
  reportId: string;
  actorId: string;
  status: ResolvableReportStatus;
  moderationAction: ModerationAction;
  moderatorNote?: string | null;
  suspensionDays?: number | null;
}

export interface AdminReportSummaryOutput {
  reportId: string;
  contextType: ReportContextType;
  reason: ReportReason;
  status: ReportStatus;
  reportedUserId: string;
  createdAt: string;
}

export interface AdminReportListOutput {
  items: AdminReportSummaryOutput[];
  pagination: PagePaginationMeta;
}

export interface AdminReportDetailOutput {
  reportId: string;
  reporterId: string;
  reportedUserId: string;
  contextType: ReportContextType;
  contextId: string | null;
  reportedSnippet: string | null;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  moderationAction: ModerationAction | null;
  moderatorNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}
