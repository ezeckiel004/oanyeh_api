import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AnonymizedProfileValues,
  AnonymizedUserValues,
  BlockRelationsResult,
  SafetyAccountSnapshot,
} from '../../domain/entities/safety.types';
import { ISafetyAccountRepository } from '../../domain/ports/safety-account.repository.port';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

export class PrismaSafetyAccountRepository implements ISafetyAccountRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findAccountById(userId: string): Promise<SafetyAccountSnapshot | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: { select: { userId: true } } },
    });

    if (!user) {
      return null;
    }

    return {
      id: user.id,
      email: user.email,
      passwordHash: user.passwordHash,
      birthDate: user.birthDate,
      role: user.role,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      phoneVerifiedAt: user.phoneVerifiedAt,
      createdAt: user.createdAt,
      hasCompletedProfile: user.profile !== null,
    };
  }

  async revokeAllRefreshTokens(userId: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt },
    });
  }

  async deleteVerificationCodes(userId: string): Promise<void> {
    await this.prisma.verificationCode.deleteMany({
      where: { userId },
    });
  }

  async deleteUserConsents(userId: string): Promise<void> {
    await this.prisma.userConsent.deleteMany({
      where: { userId },
    });
  }

  async deleteDailySuggestionsForUser(userId: string): Promise<void> {
    await this.prisma.dailySuggestion.deleteMany({
      where: {
        OR: [{ userId }, { suggestedUserId: userId }],
      },
    });
  }

  async anonymizeUser(userId: string, values: AnonymizedUserValues): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        email: values.email,
        phoneE164: values.phoneE164,
        passwordHash: values.passwordHash,
        birthDate: values.birthDate,
        status: values.status,
        emailVerifiedAt: values.emailVerifiedAt,
        phoneVerifiedAt: values.phoneVerifiedAt,
        suspendedUntil: values.suspendedUntil,
        deletedAt: values.deletedAt,
      },
    });
  }

  async anonymizeProfileIfExists(userId: string, values: AnonymizedProfileValues): Promise<void> {
    await this.prisma.userProfile.updateMany({
      where: { userId },
      data: {
        displayName: values.displayName,
        bio: values.bio,
        city: values.city,
        latitude: values.latitude,
        longitude: values.longitude,
        searchRadiusKm: values.searchRadiusKm,
        avatarUrl: values.avatarUrl,
        seekingGenders: values.seekingGenders,
        intentions: values.intentions,
        values: values.values,
        isDiscoverable: values.isDiscoverable,
      },
    });
  }

  async closeActiveRelationsForDeletedUser(
    userId: string,
    now: Date,
  ): Promise<BlockRelationsResult> {
    const activeMatches = await this.prisma.match.findMany({
      where: {
        OR: [{ userLowId: userId }, { userHighId: userId }],
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    const affectedMatchIds = activeMatches.map((m) => m.id);
    if (affectedMatchIds.length > 0) {
      await this.prisma.match.updateMany({
        where: {
          id: { in: affectedMatchIds },
          status: 'ACTIVE',
        },
        data: {
          status: 'BLOCKED',
          closedAt: now,
          closedById: userId,
        },
      });
    }

    const openJourneys = await this.prisma.duoJourney.findMany({
      where: {
        OR: [{ participantAId: userId }, { participantBId: userId }],
        status: { in: ['ACTIVE', 'COMPLETED'] },
      },
      select: { id: true },
    });
    const affectedJourneyIds = openJourneys.map((j) => j.id);
    if (affectedJourneyIds.length > 0) {
      await this.prisma.duoJourney.updateMany({
        where: {
          id: { in: affectedJourneyIds },
        },
        data: {
          status: 'BLOCKED',
        },
      });
    }

    const openConversations = await this.prisma.conversation.findMany({
      where: {
        OR: [{ participantAId: userId }, { participantBId: userId }],
        isReadOnly: false,
      },
      select: { id: true },
    });
    const affectedConversationIds = openConversations.map((c) => c.id);
    if (affectedConversationIds.length > 0) {
      await this.prisma.conversation.updateMany({
        where: {
          id: { in: affectedConversationIds },
        },
        data: {
          isReadOnly: true,
        },
      });
    }

    return {
      affectedMatchIds,
      affectedJourneyIds,
      affectedConversationIds,
    };
  }
}
