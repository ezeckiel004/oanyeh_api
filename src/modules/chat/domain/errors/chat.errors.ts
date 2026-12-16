import {
  DomainError,
  ForbiddenDomainError,
  NotFoundDomainError,
  RateLimitDomainError,
  ValidationDomainError,
} from '../../../../shared/domain/domain-error';

export class ConversationNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Conversation introuvable.');
  }
}

export class MessageNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Message introuvable dans cette conversation.');
  }
}

export class JourneyNotFoundError extends NotFoundDomainError {
  constructor() {
    super('Parcours introuvable.');
  }
}

export class ConversationAccessForbiddenError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', "Vous n'êtes pas participant à cette conversation.");
  }
}

export class ConversationBlockedError extends ForbiddenDomainError {
  constructor() {
    super('USER_BLOCKED', 'Cette conversation est inaccessible suite à un blocage.');
  }
}

export class ConversationReadOnlyError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', 'Cette conversation est en lecture seule.');
  }
}

export class JourneyAccessForbiddenError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', "Vous n'êtes pas participant à ce parcours.");
  }
}

export class JourneyClosedError extends ForbiddenDomainError {
  constructor() {
    super('FORBIDDEN', 'Ce parcours est clôturé.');
  }
}

export class InvalidMessageBodyError extends ValidationDomainError {
  constructor(message = 'Le message doit contenir entre 1 et 2000 caractères.') {
    super(message);
  }
}

export class InvalidCursorError extends ValidationDomainError {
  constructor() {
    super('Le curseur de pagination est invalide.');
  }
}

export class InvalidClientMessageIdError extends ValidationDomainError {
  constructor() {
    super("L'identifiant client du message est invalide.");
  }
}

export class InvalidReplyToMessageIdError extends ValidationDomainError {
  constructor() {
    super("L'identifiant du message cité est invalide.");
  }
}

export class ChatRateLimitExceededError extends RateLimitDomainError {
  constructor() {
    super(
      'RATE_LIMIT_EXCEEDED',
      'Vous envoyez des messages trop rapidement. Veuillez patienter quelques secondes.',
    );
  }
}

export class InvalidMediaUploadError extends ValidationDomainError {
  constructor(message = 'Le fichier média envoyé est invalide.') {
    super(message);
  }
}

export class MediaStorageNotConfiguredError extends DomainError {
  constructor() {
    super(
      'MEDIA_STORAGE_UNAVAILABLE',
      503,
      "Le service de stockage des médias n'est pas configuré.",
    );
  }
}
