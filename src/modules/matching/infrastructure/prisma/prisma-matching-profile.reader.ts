import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { CandidateProfile } from '../../domain/entities/matching-types';
import { IMatchingProfileReader } from '../../domain/ports/matching-profile-reader.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

type ProfileWithUser = {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  searchRadiusKm: number | null;
  avatarUrl: string | null;
  gender: CandidateProfile['gender'];
  seekingGenders: CandidateProfile['seekingGenders'];
  relationshipMode: CandidateProfile['relationshipMode'];
  faithPreference: CandidateProfile['faithPreference'];
  intentions: string[];
  values: string[];
  ageRangeMin: number;
  ageRangeMax: number;
  isDiscoverable: boolean;
  user: {
    birthDate: Date;
    status: CandidateProfile['accountStatus'];
  };
};

export class PrismaMatchingProfileReader implements IMatchingProfileReader {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findProfileByUserId(userId: string): Promise<CandidateProfile | null> {
    const profile = await this.prisma.userProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            birthDate: true,
            status: true,
          },
        },
      },
    });

    if (!profile) {
      return null;
    }

    return this.toDomain(profile);
  }

  async findProfilesByUserIds(userIds: readonly string[]): Promise<Map<string, CandidateProfile>> {
    if (userIds.length === 0) {
      return new Map();
    }

    const profiles = await this.prisma.userProfile.findMany({
      where: {
        userId: { in: [...userIds] },
      },
      include: {
        user: {
          select: {
            birthDate: true,
            status: true,
          },
        },
      },
    });

    const result = new Map<string, CandidateProfile>();
    for (const profile of profiles) {
      result.set(profile.userId, this.toDomain(profile));
    }
    return result;
  }

  async findDiscoverableCandidates(excludeUserIds: readonly string[]): Promise<CandidateProfile[]> {
    const profiles = await this.prisma.userProfile.findMany({
      where: {
        isDiscoverable: true,
        userId: excludeUserIds.length > 0 ? { notIn: [...excludeUserIds] } : undefined,
        user: {
          status: 'ACTIVE',
        },
      },
      include: {
        user: {
          select: {
            birthDate: true,
            status: true,
          },
        },
      },
    });

    return profiles.map((p) => this.toDomain(p));
  }

  async userExists(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    return Boolean(user && user.status !== 'DELETED');
  }

  private toDomain(row: ProfileWithUser): CandidateProfile {
    return {
      userId: row.userId,
      displayName: row.displayName,
      bio: row.bio,
      city: row.city,
      countryCode: row.countryCode,
      latitude: row.latitude,
      longitude: row.longitude,
      searchRadiusKm: row.searchRadiusKm,
      avatarUrl: row.avatarUrl,
      birthDate: row.user.birthDate,
      gender: row.gender,
      seekingGenders: [...row.seekingGenders],
      relationshipMode: row.relationshipMode,
      faithPreference: row.faithPreference,
      intentions: [...row.intentions],
      values: [...row.values],
      ageRangeMin: row.ageRangeMin,
      ageRangeMax: row.ageRangeMax,
      isDiscoverable: row.isDiscoverable,
      accountStatus: row.user.status,
    };
  }
}
