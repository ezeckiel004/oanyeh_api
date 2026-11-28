import {
  ForbiddenDomainError,
  ValidationDomainError,
} from '../../../../shared/domain/domain-error';

/**
 * Value object representing a canonical unordered pair of distinct users (`userLowId < userHighId`).
 */
export class CanonicalUserPair {
  private constructor(
    readonly userLowId: string,
    readonly userHighId: string,
  ) {}

  static create(userAId: string, userBId: string): CanonicalUserPair {
    const normalizedA = userAId.trim().toLowerCase();
    const normalizedB = userBId.trim().toLowerCase();

    if (!normalizedA || !normalizedB) {
      throw new ValidationDomainError('Les identifiants utilisateurs de la paire sont requis.');
    }

    if (normalizedA === normalizedB) {
      throw new ValidationDomainError('Impossible de former une paire avec le même utilisateur.');
    }

    const [userLowId, userHighId] =
      normalizedA < normalizedB ? [normalizedA, normalizedB] : [normalizedB, normalizedA];

    return new CanonicalUserPair(userLowId, userHighId);
  }

  contains(userId: string): boolean {
    const normalized = userId.trim().toLowerCase();
    return this.userLowId === normalized || this.userHighId === normalized;
  }

  partnerOf(userId: string): string {
    const normalized = userId.trim().toLowerCase();
    if (normalized === this.userLowId) {
      return this.userHighId;
    }
    if (normalized === this.userHighId) {
      return this.userLowId;
    }
    throw new ForbiddenDomainError('FORBIDDEN', "Vous n'appartenez pas à cette paire.");
  }

  equals(other: CanonicalUserPair): boolean {
    return this.userLowId === other.userLowId && this.userHighId === other.userHighId;
  }
}
