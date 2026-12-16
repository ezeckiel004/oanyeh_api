import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  CandidateProfile,
  ClosedUnmatchRelationsResult,
  MatchRecord,
  MatchWithDetails,
} from '../../domain/entities/matching-types';
import { MatchBlockedError, MatchNotFoundError } from '../../domain/errors/matching.errors';
import {
  CreateMatchWithConversationData,
  IMatchRepository,
} from '../../domain/ports/match.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaMatchRepository implements IMatchRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findById(matchId: string): Promise<MatchRecord | null> {
    const row = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    return row ? this.toMatchRecord(row) : null;
  }

  async findByPair(userLowId: string, userHighId: string): Promise<MatchRecord | null> {
    const row = await this.prisma.match.findUnique({
      where: {
        userLowId_userHighId: {
          userLowId,
          userHighId,
        },
      },
    });

    return row ? this.toMatchRecord(row) : null;
  }

  async findMatchedPartnerIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.match.findMany({
      where: {
        OR: [{ userLowId: userId }, { userHighId: userId }],
      },
      select: {
        userLowId: true,
        userHighId: true,
      },
    });

    return rows.map((row) => (row.userLowId === userId ? row.userHighId : row.userLowId));
  }

  async findActiveMatchesForUser(
    userId: string,
    page: number,
    limit: number,
    nowUtc: Date = new Date(),
  ): Promise<{ items: MatchWithDetails[]; total: number }> {
    const utcDayStart = new Date(
      Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate(), 0, 0, 0, 0),
    );
    const where: Prisma.MatchWhereInput = {
      status: 'ACTIVE',
      OR: [{ userLowId: userId }, { userHighId: userId }],
    };

    const [total, rows] = await Promise.all([
      this.prisma.match.count({ where }),
      this.prisma.match.findMany({
        where,
        orderBy: [{ matchedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          journey: {
            select: {
              id: true,
              status: true,
              currentTierNumber: true,
              tiers: {
                where: {
                  OR: [
                    { status: 'IN_PROGRESS' },
                    { status: 'COMPLETED', completedAt: { gte: utcDayStart } },
                  ],
                },
                select: {
                  id: true,
                  tierNumber: true,
                  status: true,
                  questionsCount: true,
                  completedAt: true,
                  answers: {
                    where: { authorUserId: userId },
                    select: { id: true },
                  },
                },
              },
            },
          },
          conversation: { select: { id: true } },
          userLow: {
            select: {
              id: true,
              birthDate: true,
              status: true,
              profile: true,
            },
          },
          userHigh: {
            select: {
              id: true,
              birthDate: true,
              status: true,
              profile: true,
            },
          },
        },
      }),
    ]);

    const items: MatchWithDetails[] = [];
    for (const row of rows) {
      const partnerUser = row.userLowId === userId ? row.userHigh : row.userLow;
      if (!partnerUser.profile) {
        continue;
      }

      let hasPendingJourneyTurn = false;
      if (row.journey && row.journey.status === 'ACTIVE') {
        const tiers = row.journey.tiers ?? [];
        const currentTier = tiers.find(
          (tier) =>
            tier.status === 'IN_PROGRESS' && tier.tierNumber === row.journey!.currentTierNumber,
        );
        const completedTodayCount = tiers.filter(
          (tier) =>
            tier.status === 'COMPLETED' &&
            tier.completedAt !== null &&
            tier.completedAt.getTime() >= utcDayStart.getTime(),
        ).length;

        if (currentTier && completedTodayCount < 2) {
          const callerAnswersCount = currentTier.answers?.length ?? 0;
          hasPendingJourneyTurn = callerAnswersCount < currentTier.questionsCount;
        }
      }

      const partnerProfile: CandidateProfile = {
        userId: partnerUser.id,
        displayName: partnerUser.profile.displayName,
        bio: partnerUser.profile.bio,
        city: partnerUser.profile.city,
        countryCode: partnerUser.profile.countryCode,
        latitude: partnerUser.profile.latitude,
        longitude: partnerUser.profile.longitude,
        searchRadiusKm: partnerUser.profile.searchRadiusKm,
        avatarUrl: partnerUser.profile.avatarUrl,
        birthDate: partnerUser.birthDate,
        gender: partnerUser.profile.gender,
        seekingGenders: [...partnerUser.profile.seekingGenders],
        relationshipMode: partnerUser.profile.relationshipMode,
        faithPreference: partnerUser.profile.faithPreference,
        intentions: [...partnerUser.profile.intentions],
        values: [...partnerUser.profile.values],
        ageRangeMin: partnerUser.profile.ageRangeMin,
        ageRangeMax: partnerUser.profile.ageRangeMax,
        isDiscoverable: partnerUser.profile.isDiscoverable,
        accountStatus: partnerUser.status,
      };

      items.push({
        match: this.toMatchRecord(row),
        partnerProfile,
        journeyId: row.journey?.id ?? null,
        conversationId: row.conversation?.id ?? null,
        hasPendingJourneyTurn,
      });
    }

    return { items, total };
  }

  async findJourneyIdByMatchId(matchId: string): Promise<string | null> {
    const journey = await this.prisma.duoJourney.findUnique({
      where: { matchId },
      select: { id: true },
    });
    return journey?.id ?? null;
  }

  async createMatchWithConversation(
    data: CreateMatchWithConversationData,
  ): Promise<{ match: MatchRecord; conversationId: string }> {
    const createdMatch = await this.prisma.match.create({
      data: {
        id: data.matchId,
        userLowId: data.userLowId,
        userHighId: data.userHighId,
        effectiveMode: data.effectiveMode,
        status: 'ACTIVE',
        matchedAt: data.matchedAt,
      },
    });

    const createdConversation = await this.prisma.conversation.create({
      data: {
        id: data.conversationId,
        matchId: createdMatch.id,
        participantAId: data.userLowId,
        participantBId: data.userHighId,
        isReadOnly: false,
        createdAt: data.matchedAt,
      },
    });

    return {
      match: this.toMatchRecord(createdMatch),
      conversationId: createdConversation.id,
    };
  }

  async unmatchAndCloseRelations(
    matchId: string,
    closedById: string,
    now: Date,
  ): Promise<ClosedUnmatchRelationsResult> {
    const updated = await this.prisma.match.updateMany({
      where: {
        id: matchId,
        status: 'ACTIVE',
      },
      data: {
        status: 'UNMATCHED',
        closedAt: now,
        closedById,
      },
    });

    const currentMatch = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!currentMatch) {
      throw new MatchNotFoundError();
    }

    if (updated.count === 0) {
      if (currentMatch.status === 'BLOCKED') {
        throw new MatchBlockedError();
      }
      return {
        transitioned: false,
        match: this.toMatchRecord(currentMatch),
        closedJourney: null,
        closedConversationId: null,
      };
    }

    const openJourney = await this.prisma.duoJourney.findUnique({
      where: { matchId },
      select: {
        id: true,
        participantAId: true,
        participantBId: true,
        status: true,
      },
    });

    let closedJourney: ClosedUnmatchRelationsResult['closedJourney'] = null;
    if (openJourney && (openJourney.status === 'ACTIVE' || openJourney.status === 'COMPLETED')) {
      const journeyUpdated = await this.prisma.duoJourney.updateMany({
        where: {
          id: openJourney.id,
          status: { in: ['ACTIVE', 'COMPLETED'] },
        },
        data: { status: 'UNMATCHED' },
      });
      if (journeyUpdated.count > 0) {
        closedJourney = {
          journeyId: openJourney.id,
          participantAId: openJourney.participantAId,
          participantBId: openJourney.participantBId,
        };
      }
    }

    const openConversation = await this.prisma.conversation.findUnique({
      where: { matchId },
      select: { id: true, isReadOnly: true },
    });

    let closedConversationId: string | null = null;
    if (openConversation && !openConversation.isReadOnly) {
      const convUpdated = await this.prisma.conversation.updateMany({
        where: {
          id: openConversation.id,
          isReadOnly: false,
        },
        data: { isReadOnly: true },
      });
      if (convUpdated.count > 0) {
        closedConversationId = openConversation.id;
      }
    }

    return {
      transitioned: true,
      match: this.toMatchRecord(currentMatch),
      closedJourney,
      closedConversationId,
    };
  }

  private toMatchRecord(row: {
    id: string;
    userLowId: string;
    userHighId: string;
    effectiveMode: MatchRecord['effectiveMode'];
    status: MatchRecord['status'];
    matchedAt: Date;
    closedAt: Date | null;
    closedById: string | null;
  }): MatchRecord {
    return {
      id: row.id,
      userLowId: row.userLowId,
      userHighId: row.userHighId,
      effectiveMode: row.effectiveMode,
      status: row.status,
      matchedAt: row.matchedAt,
      closedAt: row.closedAt,
      closedById: row.closedById,
    };
  }
}
