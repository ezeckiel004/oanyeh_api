import { ValidationDomainError } from '../../../../shared/domain/domain-error';

export class InvalidDevicePushTokenError extends ValidationDomainError {
  constructor() {
    super('Le jeton de notification push est invalide.');
  }
}
