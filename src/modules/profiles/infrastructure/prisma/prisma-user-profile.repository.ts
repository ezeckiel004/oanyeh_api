import { UserProfile as PrismaUserProfile } from '@prisma/client';
import { UserProfile } from '../../domain/entities/user-profile.entity';
import {
  IUserProfileRepository,
  UpsertUserProfileInput,
} from '../../domain/ports/user-profile.repository.port';
import { ProfilesPrismaClientLike } from './prisma-profile-user.reader';

export class PrismaUserProfileRepository implements IUserProfileRepository {
  constructor(private readonly prisma: ProfilesPrismaClientLike) {}

  async findByUserId(userId: string): Promise<UserProfile | null> {
    const record = await this.prisma.userProfile.findUnique({
      where: { userId },
    });
    return record ? this.toDomain(record) : null;
  }

  async upsert(input: UpsertUserProfileInput): Promise<UserProfile> {
    const record = await this.prisma.userProfile.upsert({
      where: { userId: input.userId },
      create: {
        userId: input.userId,
        displayName: input.displayName,
        bio: input.bio,
        city: input.city,
        countryCode: input.countryCode,
        latitude: input.latitude,
        longitude: input.longitude,
        searchRadiusKm: input.searchRadiusKm,
        avatarUrl: input.avatarUrl,
        gender: input.gender,
        seekingGenders: input.seekingGenders,
        relationshipMode: input.relationshipMode,
        faithPreference: input.faithPreference,
        intentions: input.intentions,
        values: input.values,
        ageRangeMin: input.ageRangeMin,
        ageRangeMax: input.ageRangeMax,
        isDiscoverable: input.isDiscoverable,
      },
      update: {
        displayName: input.displayName,
        bio: input.bio,
        city: input.city,
        countryCode: input.countryCode,
        latitude: input.latitude,
        longitude: input.longitude,
        searchRadiusKm: input.searchRadiusKm,
        avatarUrl: input.avatarUrl,
        gender: input.gender,
        seekingGenders: input.seekingGenders,
        relationshipMode: input.relationshipMode,
        faithPreference: input.faithPreference,
        intentions: input.intentions,
        values: input.values,
        ageRangeMin: input.ageRangeMin,
        ageRangeMax: input.ageRangeMax,
        isDiscoverable: input.isDiscoverable,
      },
    });
    return this.toDomain(record);
  }

  async resetFaithPreferenceToWithoutFaith(userId: string): Promise<void> {
    await this.prisma.userProfile.updateMany({
      where: {
        userId,
        faithPreference: 'WITH_FAITH',
      },
      data: {
        faithPreference: 'WITHOUT_FAITH',
      },
    });
  }

  async disableDiscoverable(userId: string): Promise<void> {
    await this.prisma.userProfile.updateMany({
      where: {
        userId,
        isDiscoverable: true,
      },
      data: {
        isDiscoverable: false,
      },
    });
  }

  private toDomain(record: PrismaUserProfile): UserProfile {
    return UserProfile.create({
      userId: record.userId,
      displayName: record.displayName,
      bio: record.bio,
      city: record.city,
      countryCode: record.countryCode,
      latitude: record.latitude,
      longitude: record.longitude,
      searchRadiusKm: record.searchRadiusKm,
      avatarUrl: record.avatarUrl,
      gender: record.gender,
      seekingGenders: record.seekingGenders,
      relationshipMode: record.relationshipMode,
      faithPreference: record.faithPreference,
      intentions: record.intentions,
      values: record.values,
      ageRangeMin: record.ageRangeMin,
      ageRangeMax: record.ageRangeMax,
      isDiscoverable: record.isDiscoverable,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }
}
