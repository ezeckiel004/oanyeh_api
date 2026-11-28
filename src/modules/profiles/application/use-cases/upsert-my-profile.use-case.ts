import { ValidationDomainError } from '../../../../shared/domain/domain-error';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { ConsentType } from '../../domain/entities/profile-types';
import { ProfileUserNotFoundError } from '../../domain/errors/profile.errors';
import { ProfilePolicy } from '../../domain/policies/profile.policy';
import { IProfileConsentRepository } from '../../domain/ports/profile-consent.repository.port';
import { IProfileUserReader } from '../../domain/ports/profile-user-reader.port';
import { IUserProfileRepository } from '../../domain/ports/user-profile.repository.port';
import { AgeRange } from '../../domain/value-objects/age-range.vo';
import { CountryCode } from '../../domain/value-objects/country-code.vo';
import { DisplayName } from '../../domain/value-objects/display-name.vo';
import { GeoLocation } from '../../domain/value-objects/geo-location.vo';
import { MyProfileOutput, UpsertMyProfileInput } from '../dtos/profile.dtos';
import { ProfileMapper } from '../mappers/profile.mapper';

export class UpsertMyProfileUseCase {
  constructor(
    private readonly profiles: IUserProfileRepository,
    private readonly consents: IProfileConsentRepository,
    private readonly userReader: IProfileUserReader,
    private readonly clock: IClock,
  ) {}

  async execute(input: UpsertMyProfileInput): Promise<MyProfileOutput> {
    const displayName = DisplayName.create(input.displayName);
    const countryCode = CountryCode.create(input.countryCode);
    const geoLocation = GeoLocation.create({
      latitude: input.latitude,
      longitude: input.longitude,
      searchRadiusKm: input.searchRadiusKm,
    });
    const ageRange: AgeRange = ProfilePolicy.validateAgeRange(input.ageRangeMin, input.ageRangeMax);
    const intentions = ProfilePolicy.validateIntentions(input.intentions);
    const values = ProfilePolicy.validateValues(input.values);
    const seekingGenders = ProfilePolicy.validateSeekingGenders(input.seekingGenders);

    const bio = this.normalizeOptionalText(input.bio, 500, 'La bio');
    const city = this.normalizeOptionalText(input.city, 80, 'La ville');
    const avatarUrl = this.normalizeOptionalText(input.avatarUrl, 512, "L'URL d'avatar");

    const user = await this.userReader.findById(input.userId);
    if (!user) {
      throw new ProfileUserNotFoundError();
    }

    const activeConsents = await this.consents.findActiveByUserId(input.userId);
    const activeConsentTypes = new Set<ConsentType>(activeConsents.map((c) => c.consentType));

    // R3 & R4: WITH_FAITH requires explicit SENSITIVE_DATA_FAITH_AND_VALUES consent
    ProfilePolicy.assertCanUseFaithPreference(input.faithPreference, activeConsentTypes);

    // R4: isDiscoverable may only become true when account is ACTIVE and mandatory consents are active
    const effectiveDiscoverable = ProfilePolicy.resolveDiscoverable(
      input.isDiscoverable,
      user.status,
      activeConsentTypes,
    );

    const saved = await this.profiles.upsert({
      userId: input.userId,
      displayName: displayName.value,
      bio,
      city,
      countryCode: countryCode.value,
      latitude: geoLocation.latitude,
      longitude: geoLocation.longitude,
      searchRadiusKm: geoLocation.searchRadiusKm,
      avatarUrl,
      gender: input.gender,
      seekingGenders,
      relationshipMode: input.relationshipMode,
      faithPreference: input.faithPreference,
      intentions,
      values,
      ageRangeMin: ageRange.min,
      ageRangeMax: ageRange.max,
      isDiscoverable: effectiveDiscoverable,
    });

    return ProfileMapper.toMyProfileOutput(saved, user.birthDate, this.clock.now());
  }

  private normalizeOptionalText(
    raw: string | null,
    maxLength: number,
    fieldLabel: string,
  ): string | null {
    if (raw === null) {
      return null;
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }
    if (trimmed.length > maxLength) {
      throw new ValidationDomainError(
        `${fieldLabel} ne peut pas dépasser ${maxLength} caractères.`,
      );
    }
    return trimmed;
  }
}
