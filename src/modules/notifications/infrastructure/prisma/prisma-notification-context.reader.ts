import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { normalizeNotificationUuid } from '../../domain/entities/notification-types';
import { INotificationContextReader } from '../../domain/ports/notification-context-reader.port';

export class PrismaNotificationContextReader implements INotificationContextReader {
  constructor(private readonly prisma: PrismaService) {}

  async findDisplayNamesByUserIds(userIds: string[]): Promise<Map<string, string>> {
    const normalized = Array.from(new Set(userIds.map(normalizeNotificationUuid)));
    const names = new Map<string, string>();
    if (normalized.length === 0) {
      return names;
    }

    const profiles = await this.prisma.userProfile.findMany({
      where: {
        userId: { in: normalized },
      },
      select: {
        userId: true,
        displayName: true,
      },
    });

    for (const profile of profiles) {
      const trimmed = profile.displayName.trim();
      if (trimmed.length > 0) {
        names.set(normalizeNotificationUuid(profile.userId), trimmed);
      }
    }

    return names;
  }

  async findActiveUserIds(userIds: string[]): Promise<Set<string>> {
    const normalized = Array.from(new Set(userIds.map(normalizeNotificationUuid)));
    if (normalized.length === 0) {
      return new Set<string>();
    }

    const users = await this.prisma.user.findMany({
      where: {
        id: { in: normalized },
        status: 'ACTIVE',
        deletedAt: null,
      },
      select: { id: true },
    });

    return new Set(users.map((u) => normalizeNotificationUuid(u.id)));
  }

  async areUsersBlocked(rawUserAId: string, rawUserBId: string): Promise<boolean> {
    const userAId = normalizeNotificationUuid(rawUserAId);
    const userBId = normalizeNotificationUuid(rawUserBId);

    const block = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerUserId: userAId, blockedUserId: userBId },
          { blockerUserId: userBId, blockedUserId: userAId },
        ],
      },
      select: { id: true },
    });

    return Boolean(block);
  }
}
