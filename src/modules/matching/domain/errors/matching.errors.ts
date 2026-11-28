import {
  ConflictDomainError,
  ForbiddenDomainError,
  NotFoundDomainError,
  RateLimitDomainError,
  ValidationDomainError,
} from '../../../../shared/domain/domain-error';

export class SelfDecisionNotAllowedError extends ValidationDomainError {
  constructor() {
    super('Vous ne pouvez pas enregistrer une décision sur votre propre profil.');
  }
}

export class SelfBlockNotAllowedError extends ValidationDomainError {
  constructor() {
    super('Vous ne pouvez pas vous bloquer vous-même.');
  }
}

export class RadiusLocationRequiredError extends ValidationDomainError {
  constructor() {
    super(
      'Veuillez renseigner vos coordonnées géographiques dans votre profil pour filtrer par rayon.',
    );
  }
}

export class InvalidRadiusError extends ValidationDomainError {
  constructor() {
    super('Le rayon de recherche doit être compris entre 5 et 500 km.');
  }
}

export class IncompatibleMatchModeError extends ValidationDomainError {
  constructor() {
    super('Le mode choisi est incompatible avec vos préférences mutuelles.');
  }
}

export class DiscoverableProfileRequiredError extends ForbiddenDomainError {
  constructor() {
    super(
      'FORBIDDEN',
      'Votre profil doit être complété et activé pour accéder aux suggestions quotidiennes.',
    );
  }
}

export class TargetNotInDailySuggestionsError extends ForbiddenDomainError {
  constructor() {
    super(
      'FORBIDDEN',
      'Vous ne pouvez enregistrer une décision que sur une suggestion du jour active.',
    );
  }
}

export class TargetProfileUnavailableError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', "Ce profil n'est plus disponible.");
  }
}

export class UserBlockedInteractionError extends ForbiddenDomainError {
  constructor() {
    super('USER_BLOCKED', 'Interaction impossible avec cet utilisateur.');
  }
}

export class MatchParticipantForbiddenError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', "Vous n'êtes pas participant à ce match.");
  }
}

export class MatchBlockedError extends ForbiddenDomainError {
  constructor() {
    super('USER_BLOCKED', 'Ce match a déjà été clôturé suite à un blocage.');
  }
}

export class MatchNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Match introuvable.');
  }
}

export class TargetUserNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Utilisateur introuvable.');
  }
}

export class BlockNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Aucun blocage actif trouvé pour cet utilisateur.');
  }
}

export class AlreadyMatchedError extends ConflictDomainError {
  constructor() {
    super('ALREADY_MATCHED', 'Vous avez déjà un match actif avec cette personne.');
  }
}

export class AlreadyDecidedError extends ConflictDomainError {
  constructor() {
    super('CONFLICT', 'Vous avez déjà pris une décision pour ce profil.');
  }
}

export class UserAlreadyBlockedError extends ConflictDomainError {
  constructor() {
    super('CONFLICT', 'Cet utilisateur est déjà bloqué.');
  }
}

export class DailySuggestionLimitReachedError extends RateLimitDomainError {
  constructor() {
    super(
      'DAILY_SUGGESTION_LIMIT_REACHED',
      "Vous avez atteint votre limite quotidienne de suggestions pour aujourd'hui.",
    );
  }
}
