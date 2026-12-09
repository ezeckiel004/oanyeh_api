import {
  ConflictDomainError,
  NotFoundDomainError,
  ValidationDomainError,
} from '../../../../shared/domain/domain-error';

export class QuestionNotFoundError extends NotFoundDomainError {
  constructor(questionId: string) {
    super('Question introuvable.', { questionId });
  }
}

export class QuestionCodeAlreadyExistsError extends ConflictDomainError {
  constructor(code: string) {
    super('CONFLICT', 'Une question avec ce code existe déjà.', { code });
  }
}

export class InvalidQuestionVariantError extends ValidationDomainError {
  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message, details);
  }
}

export class ReportNotFoundError extends NotFoundDomainError {
  constructor(reportId: string) {
    super('Signalement introuvable.', { reportId });
  }
}

export class ReportAlreadyFinalizedError extends ConflictDomainError {
  constructor(reportId: string, status: string) {
    super('CONFLICT', 'Ce signalement a déjà été clôturé.', { reportId, status });
  }
}

export class InvalidModerationActionError extends ValidationDomainError {
  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message, details);
  }
}

export class TargetUserNotFoundError extends NotFoundDomainError {
  constructor(userId: string) {
    super('Utilisateur cible introuvable.', { userId });
  }
}

export class CannotModerateDeletedAccountError extends ConflictDomainError {
  constructor(userId: string) {
    super('CONFLICT', 'Impossible de suspendre ou bannir un compte déjà supprimé.', { userId });
  }
}

export class CannotDowngradeBannedAccountError extends ConflictDomainError {
  constructor(userId: string) {
    super(
      'CONFLICT',
      'Impossible de rétrograder un compte définitivement banni vers une suspension temporaire.',
      { userId },
    );
  }
}
