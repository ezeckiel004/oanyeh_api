import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  AvatarClarity,
  AvatarRecord,
  IAvatarRepository,
  UpsertAvatarData,
} from '../../domain/ports/avatar.repository.port';

export class PrismaAvatarRepository implements IAvatarRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsertAvatar(data: UpsertAvatarData): Promise<AvatarRecord> {
    const saved = await this.prisma.$transaction(async (tx) => {
      const avatar = await tx.userAvatar.upsert({
        where: { userId: data.userId },
        create: {
          userId: data.userId,
          mimeType: data.mimeType,
          clearImageData: data.clearImageData,
          blurMediumData: data.blurMediumData,
          blurStrongData: data.blurStrongData,
        },
        update: {
          mimeType: data.mimeType,
          clearImageData: data.clearImageData,
          blurMediumData: data.blurMediumData,
          blurStrongData: data.blurStrongData,
        },
      });

      await tx.userProfile.updateMany({
        where: { userId: data.userId },
        data: { avatarUrl: data.avatarUrl },
      });

      return avatar;
    });

    return {
      userId: saved.userId,
      mimeType: saved.mimeType,
      clearImageData: Buffer.from(saved.clearImageData),
      blurMediumData: Buffer.from(saved.blurMediumData),
      blurStrongData: Buffer.from(saved.blurStrongData),
      updatedAt: saved.updatedAt,
    };
  }

  async findAvatarByUserId(userId: string): Promise<AvatarRecord | null> {
    const row = await this.prisma.userAvatar.findUnique({
      where: { userId },
    });
    if (!row) {
      return null;
    }
    return {
      userId: row.userId,
      mimeType: row.mimeType,
      clearImageData: Buffer.from(row.clearImageData),
      blurMediumData: Buffer.from(row.blurMediumData),
      blurStrongData: Buffer.from(row.blurStrongData),
      updatedAt: row.updatedAt,
    };
  }

  async deleteAvatar(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.userAvatar.deleteMany({
        where: { userId },
      });
      await tx.userProfile.updateMany({
        where: { userId },
        data: { avatarUrl: null },
      });
    });
  }

  async resolveViewerClarityForTarget(
    viewerUserId: string,
    targetUserId: string,
  ): Promise<AvatarClarity> {
    const normalizedViewer = viewerUserId.trim().toLowerCase();
    const normalizedTarget = targetUserId.trim().toLowerCase();

    if (normalizedViewer === normalizedTarget) {
      return 'CLEAR';
    }

    const [userLowId, userHighId] =
      normalizedViewer < normalizedTarget
        ? [normalizedViewer, normalizedTarget]
        : [normalizedTarget, normalizedViewer];

    const match = await this.prisma.match.findUnique({
      where: {
        userLowId_userHighId: {
          userLowId,
          userHighId,
        },
      },
      include: {
        journey: {
          include: {
            tiers: {
              where: { status: 'COMPLETED' },
              orderBy: { tierNumber: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    if (!match || match.status !== 'ACTIVE' || !match.journey) {
      return 'BLUR_STRONG';
    }

    if (match.journey.status === 'COMPLETED') {
      return 'CLEAR';
    }

    const maxCompletedTier = match.journey.tiers[0]?.tierNumber ?? 0;
    if (maxCompletedTier >= 5) {
      return 'CLEAR';
    }
    if (maxCompletedTier >= 2) {
      return 'BLUR_MEDIUM';
    }
    return 'BLUR_STRONG';
  }
}
