import {
  ForbiddenDomainError,
  NotFoundDomainError,
  ValidationDomainError,
} from '../../../../shared/domain/domain-error';

export class SummaryValidationError extends ValidationDomainError {
  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message, details);
  }
}

export class SummaryJourneyNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Parcours introuvable.');
  }
}

export class SummaryTierNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Palier introuvable pour ce parcours.');
  }
}

export class SummaryParticipantForbiddenError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', "Vous n'avez pas accès à ce parcours.");
  }
}

export class SummaryTierNotRevealedError extends ForbiddenDomainError {
  constructor(tierNumber: number) {
    super(
      'TIER_NOT_REVEALED',
      'Les réponses et le résumé seront révélés dès que vous aurez tous les deux terminé ce palier.',
      { tierNumber },
    );
  }
}
