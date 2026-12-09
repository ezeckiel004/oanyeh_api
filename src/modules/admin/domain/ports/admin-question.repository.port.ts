import {
  AdminQuestionRecord,
  NormalizedQuestionVariant,
  QuestionCategory,
  QuestionStatus,
  QuestionType,
} from '../entities/admin.types';

export interface ListQuestionsFilter {
  page: number;
  limit: number;
  tierNumber?: number;
  status?: QuestionStatus;
}

export interface ListQuestionsResult {
  items: AdminQuestionRecord[];
  total: number;
}

export interface CreateQuestionData {
  id: string;
  code: string;
  tierNumber: number;
  category: QuestionCategory;
  questionType: QuestionType;
  withFaith: NormalizedQuestionVariant;
  withoutFaith: NormalizedQuestionVariant;
}

export interface UpdateQuestionData {
  tierNumber?: number;
  category?: QuestionCategory;
  questionType?: QuestionType;
  withFaith?: NormalizedQuestionVariant;
  withoutFaith?: NormalizedQuestionVariant;
}

export interface IAdminQuestionRepository {
  list(filter: ListQuestionsFilter): Promise<ListQuestionsResult>;
  findById(questionId: string): Promise<AdminQuestionRecord | null>;
  findByCode(code: string): Promise<AdminQuestionRecord | null>;
  create(data: CreateQuestionData): Promise<AdminQuestionRecord>;
  update(questionId: string, data: UpdateQuestionData): Promise<AdminQuestionRecord>;
  updateStatus(questionId: string, status: QuestionStatus): Promise<AdminQuestionRecord>;
}
