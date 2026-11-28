import { RefreshSession } from '../entities/refresh-session.entity';

export interface CreateRefreshSessionInput {
  id: string;
  userId: string;
  tokenFamilyId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface IRefreshSessionRepository {
  findByTokenHash(tokenHash: string): Promise<RefreshSession | null>;
  create(input: CreateRefreshSessionInput): Promise<RefreshSession>;
  markReplacedIfActive(sessionId: string, replacedById: string, revokedAt: Date): Promise<boolean>;
  revokeFamily(tokenFamilyId: string, revokedAt: Date): Promise<void>;
  revokeAllForUser(userId: string, revokedAt: Date): Promise<void>;
}
