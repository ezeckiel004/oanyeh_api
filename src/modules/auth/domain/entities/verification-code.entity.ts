import { BaseEntity } from '../../../../shared/domain/base-entity';

export type VerificationChannel = 'EMAIL';

export interface VerificationCodeProps {
  id: string;
  userId: string;
  channel: VerificationChannel;
  target: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export class VerificationCode extends BaseEntity<string> {
  readonly userId: string;
  readonly channel: VerificationChannel;
  readonly target: string;
  readonly codeHash: string;
  readonly attempts: number;
  readonly expiresAt: Date;
  readonly consumedAt: Date | null;
  readonly createdAt: Date;

  private constructor(props: VerificationCodeProps) {
    super(props.id);
    this.userId = props.userId;
    this.channel = props.channel;
    this.target = props.target;
    this.codeHash = props.codeHash;
    this.attempts = props.attempts;
    this.expiresAt = props.expiresAt;
    this.consumedAt = props.consumedAt;
    this.createdAt = props.createdAt;
  }

  static create(props: VerificationCodeProps): VerificationCode {
    return new VerificationCode(props);
  }

  isConsumed(): boolean {
    return this.consumedAt !== null;
  }
}
