import { ProfileConsent } from '../../domain/entities/profile-consent.entity';
import { UserProfile } from '../../domain/entities/user-profile.entity';
import { ProfilePolicy } from '../../domain/policies/profile.policy';
import { MyProfileOutput, UserConsentOutput } from '../dtos/profile.dtos';

export class ProfileMapper {
  static toMyProfileOutput(profile: UserProfile, birthDate: Date, nowUtc: Date): MyProfileOutput {
    return {
      userId: profile.userId,
      displayName: profile.displayName,
      bio: profile.bio,
      city: profile.city,
      countryCode: profile.countryCode,
      hasCoordinates: profile.hasCoordinates,
      searchRadiusKm: profile.searchRadiusKm,
      avatarUrl: profile.avatarUrl,
      age: ProfilePolicy.calculateAgeInYearsUtc(birthDate, nowUtc),
      gender: profile.gender,
      seekingGenders: [...profile.seekingGenders],
      relationshipMode: profile.relationshipMode,
      faithPreference: profile.faithPreference,
      intentions: [...profile.intentions],
      values: [...profile.values],
      ageRangeMin: profile.ageRangeMin,
      ageRangeMax: profile.ageRangeMax,
      isDiscoverable: profile.isDiscoverable,
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  static toConsentOutput(consent: ProfileConsent): UserConsentOutput {
    return {
      consentType: consent.consentType,
      policyVersion: consent.policyVersion,
      granted: consent.isActive,
      grantedAt: consent.grantedAt.toISOString(),
      revokedAt: consent.revokedAt ? consent.revokedAt.toISOString() : null,
    };
  }
}
