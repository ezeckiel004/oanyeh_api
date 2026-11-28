import {
  ConflictDomainError,
  DomainError,
  ForbiddenDomainError,
  NotFoundDomainError,
  ValidationDomainError,
} from '../../../../shared/domain/domain-error';

export class JourneyNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Parcours introuvable.');
  }
}

export class MatchNotFoundForJourneyError extends NotFoundDomainError {
  constructor() {
    super('Match introuvable.');
  }
}

export class TierNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Palier introuvable.');
  }
}

export class InvalidTierNumberError extends ValidationDomainError {
  constructor(tierNumber: number) {
    super('Le numéro de palier doit être un entier compris entre 1 et 5.', {
      tierNumber,
    });
  }
}

export class JourneyParticipantForbiddenError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', "Vous n'avez pas accès à ce parcours.");
  }
}

export class TierLockedError extends ForbiddenDomainError {
  constructor(tierNumber: number) {
    super(
      'TIER_LOCKED',
      "Ce palier est encore verrouillé. Terminez d'abord le palier précédent ensemble.",
      { tierNumber },
    );
  }
}

export class MatchNotActiveForJourneyError extends ConflictDomainError {
  constructor() {
    super('CONFLICT', "Ce match n'est plus actif pour initialiser un parcours.");
  }
}

export class InsufficientPublishedQuestionsError extends DomainError {
  constructor(tierNumber: number, found: number, required: number) {
    super(
      'INTERNAL_ERROR',
      500,
      `La banque de questions publiées est insuffisante pour le palier ${tierNumber}.`,
      { tierNumber, found, required },
    );
  }
}
