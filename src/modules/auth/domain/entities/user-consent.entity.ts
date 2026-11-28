import { BaseEntity } from '../../../../shared/domain/base-entity';

export type ConsentType =
  | 'TERMS_OF_SERVICE'
  | 'PRIVACY_POLICY'
  | 'AGE_DECLARATION_18_PLUS'
  | 'SENSITIVE_DATA_FAITH_AND_VALUES'
  | 'AI_SUMMARY_PROCESSING';

export interface UserConsentProps {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export class UserConsent extends BaseEntity<string> {
  readonly userId: string;
  readonly consentType: ConsentType;
  readonly policyVersion: string;
  readonly grantedAt: Date;
  readonly revokedAt: Date | null;

  private constructor(props: UserConsentProps) {
    super(props.id);
    this.userId = props.userId;
    this.consentType = props.consentType;
    this.policyVersion = props.policyVersion;
    this.grantedAt = props.grantedAt;
    this.revokedAt = props.revokedAt;
  }

  static create(props: UserConsentProps): UserConsent {
    return new UserConsent(props);
  }
}
