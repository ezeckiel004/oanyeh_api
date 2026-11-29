import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { MatchSummaryRecord, ParticipantProfileRecord } from '../../domain/entities/journey-types';
import { IJourneyProfileReader } from '../../domain/ports/journey-profile-reader.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

type ProfileWithUserAndConsent = {
  userId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  avatarUrl: string | null;
  relationshipMode: ParticipantProfileRecord['relationshipMode'];
  faithPreference: ParticipantProfileRecord['faithPreference'];
  intentions: string[];
  values: string[];
  user: {
    birthDate: Date;
    consents: Array<{ id: string }>;
  };
};

export class PrismaJourneyProfileReader implements IJourneyProfileReader {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findParticipantState(userId: string): Promise<ParticipantProfileRecord | null> {
    const profile = await this.prisma.userProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            birthDate: true,
            consents: {
              where: {
                consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
                revokedAt: null,
              },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    return profile ? this.toParticipantRecord(profile) : null;
  }

  async findParticipantStates(
    userIds: readonly string[],
  ): Promise<Map<string, ParticipantProfileRecord>> {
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
            consents: {
              where: {
                consentType: 'SENSITIVE_DATA_FAITH_AND_VALUES',
                revokedAt: null,
              },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    const result = new Map<string, ParticipantProfileRecord>();
    for (const profile of profiles) {
      result.set(profile.userId, this.toParticipantRecord(profile));
    }
    return result;
  }

  async findMatchById(matchId: string): Promise<MatchSummaryRecord | null> {
    const row = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: {
        id: true,
        userLowId: true,
        userHighId: true,
        effectiveMode: true,
        status: true,
        matchedAt: true,
      },
    });

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      userLowId: row.userLowId,
      userHighId: row.userHighId,
      effectiveMode: row.effectiveMode,
      status: row.status,
      matchedAt: row.matchedAt,
    };
  }

  private toParticipantRecord(row: ProfileWithUserAndConsent): ParticipantProfileRecord {
    return {
      userId: row.userId,
      displayName: row.displayName,
      bio: row.bio,
      city: row.city,
      countryCode: row.countryCode,
      latitude: row.latitude,
      longitude: row.longitude,
      avatarUrl: row.avatarUrl,
      birthDate: row.user.birthDate,
      relationshipMode: row.relationshipMode,
      faithPreference: row.faithPreference,
      intentions: [...row.intentions],
      values: [...row.values],
      hasActiveFaithConsent: row.user.consents.length > 0,
    };
  }
}
