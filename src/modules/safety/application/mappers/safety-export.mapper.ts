import { SafetyUserDataExportBundle } from '../../domain/entities/safety.types';
import { AccountAnonymizer } from '../../domain/policies/account-anonymizer';
import { UserDataExportOutput } from '../dtos/safety.dtos';

export class SafetyExportMapper {
  static toOutput(bundle: SafetyUserDataExportBundle, now: Date): UserDataExportOutput {
    const { account, profile, consents, ownAnswers, ownMessages } = bundle;

    return {
      exportedAt: now.toISOString(),
      account: {
        id: account.id,
        email: account.email,
        role: account.role,
        status: account.status,
        emailVerified: account.emailVerifiedAt !== null,
        phoneVerified: account.phoneVerifiedAt !== null,
        hasCompletedProfile: account.hasCompletedProfile,
        createdAt: account.createdAt.toISOString(),
      },
      profile: profile
        ? {
            userId: profile.userId,
            displayName: profile.displayName,
            bio: profile.bio,
            city: profile.city,
            countryCode: profile.countryCode,
            hasCoordinates: profile.hasCoordinates,
            searchRadiusKm: profile.searchRadiusKm,
            avatarUrl: profile.avatarUrl,
            age: AccountAnonymizer.computeAgeInYearsUtc(account.birthDate, now),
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
          }
        : null,
      consents: consents.map((consent) => ({
        consentType: consent.consentType,
        policyVersion: consent.policyVersion,
        granted: consent.revokedAt === null,
        grantedAt: consent.grantedAt.toISOString(),
        revokedAt: consent.revokedAt ? consent.revokedAt.toISOString() : null,
      })),
      ownAnswers: ownAnswers.map((answer) => ({
        journeyId: answer.journeyId,
        tierNumber: answer.tierNumber,
        promptText: answer.promptText,
        selectedOptionLabel: answer.selectedOptionLabel,
        textResponse: answer.textResponse,
        submittedAt: answer.submittedAt.toISOString(),
      })),
      ownMessages: ownMessages.map((message) => ({
        conversationId: message.conversationId,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
      })),
    };
  }
}
