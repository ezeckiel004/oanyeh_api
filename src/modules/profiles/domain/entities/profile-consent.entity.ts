import { BaseEntity } from '../../../../shared/domain/base-entity';
import { ConsentType } from './profile-types';

export interface ProfileConsentProps {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export class ProfileConsent extends BaseEntity<string> {
  readonly userId: string;
  readonly consentType: ConsentType;
  readonly policyVersion: string;
  readonly grantedAt: Date;
  readonly revokedAt: Date | null;

  private constructor(props: ProfileConsentProps) {
    super(props.id);
    this.userId = props.userId;
    this.consentType = props.consentType;
    this.policyVersion = props.policyVersion;
    this.grantedAt = props.grantedAt;
    this.revokedAt = props.revokedAt;
  }

  static create(props: ProfileConsentProps): ProfileConsent {
    return new ProfileConsent(props);
  }

  get isActive(): boolean {
    return this.revokedAt === null;
  }
}
