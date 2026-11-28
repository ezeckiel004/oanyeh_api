import {
  AnonymizedProfileValues,
  AnonymizedUserValues,
  BlockRelationsResult,
  SafetyAccountSnapshot,
} from '../entities/safety.types';

export interface ISafetyAccountRepository {
  findAccountById(userId: string): Promise<SafetyAccountSnapshot | null>;
  revokeAllRefreshTokens(userId: string, revokedAt: Date): Promise<void>;
  deleteVerificationCodes(userId: string): Promise<void>;
  deleteUserConsents(userId: string): Promise<void>;
  deleteDailySuggestionsForUser(userId: string): Promise<void>;
  anonymizeUser(userId: string, values: AnonymizedUserValues): Promise<void>;
  anonymizeProfileIfExists(userId: string, values: AnonymizedProfileValues): Promise<void>;
  closeActiveRelationsForDeletedUser(userId: string, now: Date): Promise<BlockRelationsResult>;
}
