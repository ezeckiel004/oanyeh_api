import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  DevicePushPlatformType,
  DevicePushTokenRecord,
  normalizeNotificationUuid,
} from '../../domain/entities/notification-types';
import {
  IDevicePushTokenRepository,
  UpsertDevicePushTokenInput,
} from '../../domain/ports/device-push-token.repository.port';

export class PrismaDevicePushTokenRepository implements IDevicePushTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsertToken(input: UpsertDevicePushTokenInput): Promise<DevicePushTokenRecord> {
    const userId = normalizeNotificationUuid(input.userId);
    const row = await this.prisma.devicePushToken.upsert({
      where: { token: input.token },
      create: {
        id: normalizeNotificationUuid(input.id),
        userId,
        token: input.token,
        platform: input.platform,
        lastSeenAt: input.now,
      },
      update: {
        userId,
        platform: input.platform,
        lastSeenAt: input.now,
      },
    });

    return {
      id: row.id,
      userId: row.userId,
      token: row.token,
      platform: row.platform as DevicePushPlatformType,
      lastSeenAt: row.lastSeenAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async deleteTokenForUser(userId: string, token: string): Promise<void> {
    await this.prisma.devicePushToken.deleteMany({
      where: {
        userId: normalizeNotificationUuid(userId),
        token,
      },
    });
  }

  async deleteAllForUser(userId: string): Promise<void> {
    await this.prisma.devicePushToken.deleteMany({
      where: {
        userId: normalizeNotificationUuid(userId),
      },
    });
  }

  async deleteTokens(tokens: string[]): Promise<void> {
    const unique = Array.from(new Set(tokens.filter((t) => t.trim().length > 0)));
    if (unique.length === 0) {
      return;
    }

    await this.prisma.devicePushToken.deleteMany({
      where: {
        token: { in: unique },
      },
    });
  }

  async findTokensByUserIds(userIds: string[]): Promise<Map<string, string[]>> {
    const normalizedIds = Array.from(new Set(userIds.map(normalizeNotificationUuid)));
    const result = new Map<string, string[]>();
    if (normalizedIds.length === 0) {
      return result;
    }

    const rows = await this.prisma.devicePushToken.findMany({
      where: {
        userId: { in: normalizedIds },
      },
      orderBy: [{ lastSeenAt: 'desc' }],
      select: {
        userId: true,
        token: true,
      },
    });

    for (const row of rows) {
      const uid = normalizeNotificationUuid(row.userId);
      const list = result.get(uid) ?? [];
      list.push(row.token);
      result.set(uid, list);
    }

    return result;
  }
}
