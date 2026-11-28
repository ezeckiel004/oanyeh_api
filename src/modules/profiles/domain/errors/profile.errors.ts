import { ForbiddenDomainError, NotFoundDomainError } from '../../../../shared/domain/domain-error';

export class ProfileNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Profil introuvable.');
  }
}

export class ProfileUserNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Compte utilisateur introuvable.');
  }
}

export class FaithConsentRequiredError extends ForbiddenDomainError {
  constructor() {
    super(
      'CONSENT_REQUIRED',
      "Le consentement explicite concernant la foi et les valeurs est requis pour activer l'option foi.",
      { requiredConsent: 'SENSITIVE_DATA_FAITH_AND_VALUES' },
    );
  }
}
