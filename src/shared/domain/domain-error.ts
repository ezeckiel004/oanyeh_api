export type StandardErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'TOKEN_EXPIRED'
  | 'REFRESH_TOKEN_REUSED'
  | 'FORBIDDEN'
  | 'UNDERAGE_NOT_ALLOWED'
  | 'CONSENT_REQUIRED'
  | 'TIER_LOCKED'
  | 'DAILY_TIER_LIMIT_REACHED'
  | 'TIER_NOT_REVEALED'
  | 'TIER_ALREADY_COMPLETED'
  | 'AI_COMPANION_UNAVAILABLE'
  | 'USER_BLOCKED'
  | 'ACCOUNT_SUSPENDED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'ALREADY_ANSWERED'
  | 'ALREADY_MATCHED'
  | 'EMAIL_ALREADY_EXISTS'
  | 'RATE_LIMIT_EXCEEDED'
  | 'DAILY_SUGGESTION_LIMIT_REACHED'
  | 'INTERNAL_ERROR';

export class DomainError extends Error {
  constructor(
    public readonly errorCode: StandardErrorCode | string,
    public readonly statusCode: number,
    message: string,
    public readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationDomainError extends DomainError {
  constructor(message: string, details: Record<string, unknown> = {}) {
    super('VALIDATION_ERROR', 400, message, details);
  }
}

export class UnauthorizedDomainError extends DomainError {
  constructor(
    errorCode: 'UNAUTHORIZED' | 'TOKEN_EXPIRED' | 'REFRESH_TOKEN_REUSED' = 'UNAUTHORIZED',
    message = 'Authentification requise ou expirée.',
    details: Record<string, unknown> = {},
  ) {
    super(errorCode, 401, message, details);
  }
}

export class ForbiddenDomainError extends DomainError {
  constructor(
    errorCode:
      | 'FORBIDDEN'
      | 'UNDERAGE_NOT_ALLOWED'
      | 'CONSENT_REQUIRED'
      | 'TIER_LOCKED'
      | 'DAILY_TIER_LIMIT_REACHED'
      | 'TIER_NOT_REVEALED'
      | 'AI_COMPANION_UNAVAILABLE'
      | 'USER_BLOCKED'
      | 'ACCOUNT_SUSPENDED' = 'FORBIDDEN',
    message = "Vous n'avez pas accès à cette ressource.",
    details: Record<string, unknown> = {},
  ) {
    super(errorCode, 403, message, details);
  }
}

export class NotFoundDomainError extends DomainError {
  constructor(message = 'Ressource introuvable.', details: Record<string, unknown> = {}) {
    super('NOT_FOUND', 404, message, details);
  }
}

export class ConflictDomainError extends DomainError {
  constructor(
    errorCode:
      | 'CONFLICT'
      | 'ALREADY_ANSWERED'
      | 'ALREADY_MATCHED'
      | 'EMAIL_ALREADY_EXISTS'
      | 'TIER_ALREADY_COMPLETED' = 'CONFLICT',
    message = "Conflit d'état métier.",
    details: Record<string, unknown> = {},
  ) {
    super(errorCode, 409, message, details);
  }
}

export class RateLimitDomainError extends DomainError {
  constructor(
    errorCode: 'RATE_LIMIT_EXCEEDED' | 'DAILY_SUGGESTION_LIMIT_REACHED' = 'RATE_LIMIT_EXCEEDED',
    message = 'Limite de requêtes atteinte. Veuillez réessayer plus tard.',
    details: Record<string, unknown> = {},
  ) {
    super(errorCode, 429, message, details);
  }
}
