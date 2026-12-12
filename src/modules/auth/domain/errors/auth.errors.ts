import {
  ConflictDomainError,
  ForbiddenDomainError,
  RateLimitDomainError,
  UnauthorizedDomainError,
} from '../../../../shared/domain/domain-error';

export class UnderageNotAllowedError extends ForbiddenDomainError {
  constructor() {
    super('UNDERAGE_NOT_ALLOWED', 'OANYEH est réservé aux personnes âgées de 18 ans et plus.');
  }
}

export class EmailAlreadyExistsError extends ConflictDomainError {
  constructor() {
    super('EMAIL_ALREADY_EXISTS', 'Un compte existe déjà avec cette adresse e-mail.');
  }
}

export class PhoneAlreadyExistsError extends ConflictDomainError {
  constructor() {
    super('CONFLICT', 'Ce numéro de téléphone est déjà associé à un compte.');
  }
}

export class InvalidCredentialsError extends UnauthorizedDomainError {
  constructor() {
    super('UNAUTHORIZED', 'Identifiants invalides.');
  }
}

export class LoginRateLimitError extends RateLimitDomainError {
  constructor() {
    super(
      'RATE_LIMIT_EXCEEDED',
      'Trop de tentatives de connexion. Réessayez dans quelques instants.',
    );
  }
}

export class InvalidVerificationCodeError extends UnauthorizedDomainError {
  constructor() {
    super('UNAUTHORIZED', 'Code de vérification invalide ou expiré.');
  }
}

export class OtpAttemptsExceededError extends RateLimitDomainError {
  constructor() {
    super(
      'RATE_LIMIT_EXCEEDED',
      'Nombre maximal de tentatives atteint. Veuillez demander un nouveau code.',
    );
  }
}

export class OtpResendRateLimitError extends RateLimitDomainError {
  constructor() {
    super(
      'RATE_LIMIT_EXCEEDED',
      'Trop de demandes de code de vérification. Veuillez réessayer dans quelques minutes.',
    );
  }
}

export class EmailNotVerifiedError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', 'Veuillez vérifier votre adresse e-mail avant de vous connecter.');
  }
}

export class AccountSuspendedOrDisabledError extends ForbiddenDomainError {
  constructor() {
    super('ACCOUNT_SUSPENDED', 'Ce compte est suspendu ou désactivé.');
  }
}

export class InvalidRefreshTokenError extends UnauthorizedDomainError {
  constructor() {
    super('UNAUTHORIZED', 'Jeton de rafraîchissement invalide.');
  }
}

export class RefreshTokenExpiredError extends UnauthorizedDomainError {
  constructor() {
    super('TOKEN_EXPIRED', 'Votre session a expiré.');
  }
}

export class RefreshTokenReusedError extends UnauthorizedDomainError {
  constructor() {
    super(
      'REFRESH_TOKEN_REUSED',
      'Réutilisation de jeton détectée : toutes les sessions associées ont été révoquées.',
    );
  }
}
