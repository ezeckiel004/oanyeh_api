import { BaseEntity } from '../../../../shared/domain/base-entity';

export interface RefreshSessionProps {
  id: string;
  userId: string;
  tokenFamilyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
  createdAt: Date;
}

export class RefreshSession extends BaseEntity<string> {
  readonly userId: string;
  readonly tokenFamilyId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly replacedById: string | null;
  readonly createdAt: Date;

  private constructor(props: RefreshSessionProps) {
    super(props.id);
    this.userId = props.userId;
    this.tokenFamilyId = props.tokenFamilyId;
    this.tokenHash = props.tokenHash;
    this.expiresAt = props.expiresAt;
    this.revokedAt = props.revokedAt;
    this.replacedById = props.replacedById;
    this.createdAt = props.createdAt;
  }

  static create(props: RefreshSessionProps): RefreshSession {
    return new RefreshSession(props);
  }

  isRevoked(): boolean {
    return this.revokedAt !== null;
  }

  isReplaced(): boolean {
    return this.replacedById !== null;
  }

  isReused(): boolean {
    return this.isRevoked() || this.isReplaced();
  }

  isExpired(now: Date): boolean {
    return this.expiresAt.getTime() <= now.getTime();
  }
}
