import { ProfileConsent } from '../entities/profile-consent.entity';
import { ConsentType } from '../entities/profile-types';

export interface CreateProfileConsentInput {
  id: string;
  userId: string;
  consentType: ConsentType;
  policyVersion: string;
  grantedAt: Date;
  revokedAt: Date | null;
}

export interface IProfileConsentRepository {
  findAllByUserId(userId: string): Promise<ProfileConsent[]>;
  findActiveByUserId(userId: string): Promise<ProfileConsent[]>;
  findByUserIdAndType(userId: string, consentType: ConsentType): Promise<ProfileConsent[]>;
  revokeActiveByType(userId: string, consentType: ConsentType, revokedAt: Date): Promise<number>;
  create(input: CreateProfileConsentInput): Promise<ProfileConsent>;
}
