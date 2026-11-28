import { ConsentType, UserConsent } from '../entities/user-consent.entity';

export interface CreateUserConsentInput {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
}

export interface IUserConsentRepository {
  createMany(inputs: readonly CreateUserConsentInput[]): Promise<UserConsent[]>;
}
