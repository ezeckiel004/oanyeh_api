export type AccountRole = 'USER' | 'MODERATOR' | 'ADMIN';

export type AccountStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';

export type FaithPreference = 'WITH_FAITH' | 'WITHOUT_FAITH';

export type QuestionCategory =
  | 'DAILY_LIFE'
  | 'VALUES'
  | 'COMMUNICATION'
  | 'RELATIONSHIP_VISION'
  | 'FAITH_AND_MEANING'
  | 'FUTURE_PLANS'
  | 'HUMOR_AND_FUN'
  | 'SCENARIOS_AND_DILEMMAS';

export type QuestionType = 'CHOICE_WITH_NOTE' | 'SINGLE_CHOICE' | 'OPEN_TEXT';

export type QuestionStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export type ReportContextType = 'PROFILE' | 'CHAT_MESSAGE' | 'JOURNEY_ANSWER';

export type ReportReason =
  | 'HARASSMENT'
  | 'INAPPROPRIATE_CONTENT'
  | 'UNDERAGE_SUSPECTED'
  | 'SPAM_SCAM'
  | 'HATE_SPEECH'
  | 'OTHER';

export type ReportStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';

export type ModerationAction = 'NONE' | 'WARNING' | 'SUSPEND_USER' | 'BAN_USER';

export interface QuestionOptionInput {
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface QuestionVariantInput {
  promptText: string;
  helperText?: string | null;
  options: QuestionOptionInput[];
}

export interface NormalizedQuestionOption {
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface NormalizedQuestionVariant {
  promptText: string;
  helperText: string | null;
  options: NormalizedQuestionOption[];
}

export interface AdminQuestionOptionRecord {
  id: string;
  variantId: string;
  optionKey: string;
  label: string;
  orderIndex: number;
}

export interface AdminQuestionVariantRecord {
  id: string;
  questionId: string;
  faithMode: FaithPreference;
  promptText: string;
  helperText: string | null;
  options: AdminQuestionOptionRecord[];
}

export interface AdminQuestionRecord {
  id: string;
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  status: QuestionStatus;
  createdAt: Date;
  updatedAt: Date;
  withFaith: AdminQuestionVariantRecord | null;
  withoutFaith: AdminQuestionVariantRecord | null;
}

export interface AdminReportRecord {
  id: string;
  reporterId: string;
  reportedUserId: string;
  contextType: ReportContextType;
  contextId: string | null;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  moderationAction: ModerationAction | null;
  moderatorNote: string | null;
  reviewedById: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface AdminReportDetailRecord extends AdminReportRecord {
  reportedSnippet: string | null;
}

export interface AdminModerationLogRecord {
  id: string;
  reportId: string | null;
  actorId: string;
  targetUserId: string;
  action: ModerationAction;
  reasonCode: string;
  createdAt: Date;
}
