import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../../shared/config/env.schema';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  resolvePublicApiBaseUrl,
  signSignedAvatarUrl,
} from '../../../../shared/infrastructure/security/avatar-url-signature';
import { normalizeNotificationUuid } from '../../domain/entities/notification-types';
import {
  ChatMessageNotificationContext,
  ChatNotificationMediaType,
  INotificationContextReader,
} from '../../domain/ports/notification-context-reader.port';

export class PrismaNotificationContextReader implements INotificationContextReader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService?: ConfigService<EnvConfig, true>,
  ) {}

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

  async findChatMessageNotificationContext(
    rawMessageId: string,
    rawSenderId: string,
    rawRecipientId: string,
  ): Promise<ChatMessageNotificationContext> {
    const messageId = normalizeNotificationUuid(rawMessageId);
    const senderId = normalizeNotificationUuid(rawSenderId);
    const recipientId = normalizeNotificationUuid(rawRecipientId);

    const prismaRecord = this.prisma as unknown as {
      message?: {
        findUnique?: (args: unknown) => Promise<{
          body?: string;
          mediaType?: ChatNotificationMediaType;
          mediaDurationMs?: number | null;
        } | null>;
      };
      userAvatar?: {
        findUnique?: (args: unknown) => Promise<{ userId?: string } | null>;
      };
    };

    const [profile, message, avatar] = await Promise.all([
      this.prisma.userProfile.findUnique({
        where: { userId: senderId },
        select: { displayName: true, avatarUrl: true },
      }),
      typeof prismaRecord.message?.findUnique === 'function'
        ? prismaRecord.message.findUnique({
            where: { id: messageId },
            select: { body: true, mediaType: true, mediaDurationMs: true },
          })
        : Promise.resolve(null),
      typeof prismaRecord.userAvatar?.findUnique === 'function'
        ? prismaRecord.userAvatar.findUnique({
            where: { userId: senderId },
            select: { userId: true },
          })
        : Promise.resolve(null),
    ]);

    const senderDisplayName = profile?.displayName?.trim() || null;
    const messagePreview = typeof message?.body === 'string' ? message.body : null;
    const mediaType = message?.mediaType ?? 'TEXT';
    const mediaDurationMs =
      typeof message?.mediaDurationMs === 'number' ? message.mediaDurationMs : null;

    let senderAvatarUrl: string | null = null;
    if (avatar && this.configService) {
      const publicBaseUrl = resolvePublicApiBaseUrl(
        this.configService.get('APP_URL', { infer: true }),
        process.env.RENDER_EXTERNAL_URL,
      );
      const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
      if (publicBaseUrl && secret) {
        senderAvatarUrl = signSignedAvatarUrl({
          baseUrl: publicBaseUrl,
          targetUserId: senderId,
          viewerUserId: recipientId,
          secret,
        });
      }
    } else if (profile?.avatarUrl) {
      const candidate = profile.avatarUrl.trim();
      if (
        candidate.startsWith('https://') &&
        !candidate.includes('localhost') &&
        !candidate.includes('127.0.0.1')
      ) {
        senderAvatarUrl = candidate;
      }
    }

    return {
      senderDisplayName,
      senderAvatarUrl,
      messagePreview,
      mediaType,
      mediaDurationMs,
    };
  }
}
