import {
  ForbiddenDomainError,
  NotFoundDomainError,
  UnauthorizedDomainError,
  ValidationDomainError,
} from '../../../../shared/domain/domain-error';

export class SelfReportNotAllowedError extends ValidationDomainError {
  constructor() {
    super('Vous ne pouvez pas vous signaler vous-même.');
  }
}

export class MissingReportContextIdError extends ValidationDomainError {
  constructor(message = "L'identifiant du contenu signalé est requis pour ce type de contexte.") {
    super(message);
  }
}

export class InvalidReportContextError extends ValidationDomainError {
  constructor(message = 'Le contexte du signalement est invalide.') {
    super(message);
  }
}

export class ReportedUserNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Utilisateur signalé introuvable.');
  }
}

export class ReportTargetNotFoundError extends NotFoundDomainError {
  constructor(message = 'Le contenu signalé est introuvable.') {
    super(message);
  }
}

export class ReportContextForbiddenError extends ForbiddenDomainError {
  constructor(message = "Vous n'avez pas accès au contenu signalé.") {
    super('FORBIDDEN', message);
  }
}

export class JourneyAnswerNotRevealedForReportError extends ForbiddenDomainError {
  constructor() {
    super(
      'TIER_NOT_REVEALED',
      'Vous ne pouvez signaler une réponse qu’une fois le palier terminé et révélé.',
    );
  }
}

export class InvalidDeleteConfirmationError extends ValidationDomainError {
  constructor() {
    super("Le texte de confirmation doit être exactement 'SUPPRIMER'.");
  }
}

export class InvalidCurrentPasswordError extends UnauthorizedDomainError {
  constructor() {
    super('UNAUTHORIZED', 'Mot de passe actuel invalide.');
  }
}

export class AccountDeletedOrUnavailableError extends UnauthorizedDomainError {
  constructor() {
    super('UNAUTHORIZED', 'Compte introuvable ou déjà supprimé.');
  }
}

export class AccountNotFoundForSafetyError extends NotFoundDomainError {
  constructor() {
    super('Compte introuvable.');
  }
}

export class AccountSuspendedForSafetyError extends ForbiddenDomainError {
  constructor(message = 'Ce compte est suspendu ou supprimé.') {
    super('ACCOUNT_SUSPENDED', message);
  }
}
