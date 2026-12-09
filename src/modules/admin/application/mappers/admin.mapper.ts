import {
  AdminQuestionRecord,
  AdminQuestionVariantRecord,
  AdminReportDetailRecord,
  AdminReportRecord,
} from '../../domain/entities/admin.types';
import {
  AdminQuestionVariantOutput,
  AdminQuestionViewOutput,
  AdminReportDetailOutput,
  AdminReportSummaryOutput,
} from '../dtos/admin.dtos';

export class AdminMapper {
  static toQuestionView(record: AdminQuestionRecord): AdminQuestionViewOutput {
    return {
      id: record.id,
      code: record.code,
      tierNumber: record.tierNumber,
      category: record.category,
      questionType: record.questionType,
      status: record.status,
      withFaith: this.toVariantOutput(record.withFaith),
      withoutFaith: this.toVariantOutput(record.withoutFaith),
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  static toVariantOutput(variant: AdminQuestionVariantRecord | null): AdminQuestionVariantOutput {
    if (!variant) {
      return {
        promptText: '',
        helperText: null,
        options: [],
      };
    }

    return {
      promptText: variant.promptText,
      helperText: variant.helperText,
      options: [...variant.options]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((option) => ({
          optionKey: option.optionKey,
          label: option.label,
          orderIndex: option.orderIndex,
        })),
    };
  }

  static toReportSummary(record: AdminReportRecord): AdminReportSummaryOutput {
    return {
      reportId: record.id,
      contextType: record.contextType,
      reason: record.reason,
      status: record.status,
      reportedUserId: record.reportedUserId,
      createdAt: record.createdAt.toISOString(),
    };
  }

  static toReportDetail(record: AdminReportDetailRecord): AdminReportDetailOutput {
    return {
      reportId: record.id,
      reporterId: record.reporterId,
      reportedUserId: record.reportedUserId,
      contextType: record.contextType,
      contextId: record.contextId,
      reportedSnippet: record.reportedSnippet,
      reason: record.reason,
      details: record.details,
      status: record.status,
      moderationAction: record.moderationAction,
      moderatorNote: record.moderatorNote,
      createdAt: record.createdAt.toISOString(),
      resolvedAt: record.resolvedAt ? record.resolvedAt.toISOString() : null,
    };
  }
}
