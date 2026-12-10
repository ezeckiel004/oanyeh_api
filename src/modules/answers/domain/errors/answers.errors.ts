import {
  ConflictDomainError,
  ForbiddenDomainError,
  NotFoundDomainError,
  ValidationDomainError,
} from '../../../../shared/domain/domain-error';

export class InvalidAnswerTierNumberError extends ValidationDomainError {
  constructor(tierNumber: number) {
    super('Le numéro de palier doit être un entier compris entre 1 et 30.', {
      tierNumber,
    });
  }
}

export class AnswerValidationError extends ValidationDomainError {
  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message, details);
  }
}

export class AnswerJourneyNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Parcours introuvable.');
  }
}

export class AnswerTierNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Palier introuvable.');
  }
}

export class AnswerQuestionNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Question du parcours introuvable dans ce palier.');
  }
}

export class AnswerJourneyParticipantForbiddenError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', "Vous n'avez pas accès à ce parcours.");
  }
}

export class AnswerJourneyNotActiveError extends ConflictDomainError {
  constructor() {
    super('CONFLICT', "Ce parcours n'est plus actif.");
  }
}

export class TierLockedForAnswerError extends ForbiddenDomainError {
  constructor(tierNumber: number) {
    super(
      'TIER_LOCKED',
      "Ce palier est encore verrouillé. Terminez d'abord le palier précédent ensemble.",
      { tierNumber },
    );
  }
}

export class DailyTierLimitReachedError extends ForbiddenDomainError {
  constructor(tierNumber: number, nextTierAvailableAt: Date, dailyTierLimit = 2) {
    super(
      'DAILY_TIER_LIMIT_REACHED',
      "Vous avez complété vos 2 paliers du jour. Le prochain palier s'ouvrira à minuit.",
      {
        tierNumber,
        nextTierAvailableAt: nextTierAvailableAt.toISOString(),
        dailyTierLimit,
      },
    );
  }
}

export class TierAlreadyCompletedError extends ConflictDomainError {
  constructor(tierNumber: number) {
    super('TIER_ALREADY_COMPLETED', 'Ce palier est déjà complété. Les réponses sont immuables.', {
      tierNumber,
    });
  }
}

export class QuestionAlreadyAnsweredError extends ConflictDomainError {
  constructor(journeyQuestionId: string) {
    super('ALREADY_ANSWERED', 'Vous avez déjà répondu à cette question.', {
      journeyQuestionId,
    });
  }
}

export class TierNotRevealedError extends ForbiddenDomainError {
  constructor(tierNumber: number) {
    super(
      'TIER_NOT_REVEALED',
      'Les réponses seront révélées dès que vous aurez tous les deux terminé ce palier.',
      { tierNumber },
    );
  }
}
