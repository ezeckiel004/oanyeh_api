import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import {
  MessageMediaType,
  MessageRecord,
  MessageReplyPreviewRecord,
  MessageSenderType,
} from '../../domain/entities/chat-types';
import { CursorPosition } from '../../domain/policies/cursor-pagination.policy';
import { CreateMessageData, IMessageRepository } from '../../domain/ports/message.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

const REPLY_TO_SELECT = {
  id: true,
  senderId: true,
  senderType: true,
  body: true,
  createdAt: true,
} as const;

export class PrismaMessageRepository implements IMessageRepository {
  constructor(private readonly prisma: PrismaClientLike) {}

  async findPageByCursor(
    rawConversationId: string,
    limit: number,
    cursor?: CursorPosition,
  ): Promise<MessageRecord[]> {
    const conversationId = normalizeUuid(rawConversationId);

    const where: Prisma.MessageWhereInput = {
      conversationId,
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              {
                createdAt: cursor.createdAt,
                id: { lt: cursor.id },
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.message.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      include: {
        replyTo: { select: REPLY_TO_SELECT },
      },
    });

    return rows.map((row) => this.toMessageRecord(row));
  }

  async findByIdInConversation(
    rawConversationId: string,
    rawMessageId: string,
  ): Promise<MessageRecord | null> {
    const conversationId = normalizeUuid(rawConversationId);
    const messageId = normalizeUuid(rawMessageId);

    const row = await this.prisma.message.findFirst({
      where: {
        id: messageId,
        conversationId,
      },
      include: {
        replyTo: { select: REPLY_TO_SELECT },
      },
    });

    return row ? this.toMessageRecord(row) : null;
  }

  async create(data: CreateMessageData): Promise<MessageRecord> {
    const senderType = data.senderType ?? (data.senderId ? 'USER' : 'AI_COMPANION');
    const row = await this.prisma.message.create({
      data: {
        id: normalizeUuid(data.id),
        conversationId: normalizeUuid(data.conversationId),
        senderId: data.senderId ? normalizeUuid(data.senderId) : null,
        senderType,
        replyToMessageId: data.replyToMessageId ? normalizeUuid(data.replyToMessageId) : null,
        mediaType: data.mediaType ?? 'TEXT',
        mediaKey: data.mediaKey ?? null,
        mediaMimeType: data.mediaMimeType ?? null,
        mediaSizeBytes: data.mediaSizeBytes ?? null,
        mediaDurationMs: data.mediaDurationMs ?? null,
        body: data.body,
        createdAt: data.createdAt,
      },
      include: {
        replyTo: { select: REPLY_TO_SELECT },
      },
    });

    return this.toMessageRecord(row);
  }

  async markAsReadUpTo(
    rawConversationId: string,
    rawReaderId: string,
    upToCreatedAt: Date,
    rawUpToMessageId: string,
    readAt: Date,
  ): Promise<number> {
    const conversationId = normalizeUuid(rawConversationId);
    const readerId = normalizeUuid(rawReaderId);
    const upToMessageId = normalizeUuid(rawUpToMessageId);

    const result = await this.prisma.message.updateMany({
      where: {
        conversationId,
        OR: [{ senderId: null }, { senderId: { not: readerId } }],
        readAt: null,
        AND: [
          {
            OR: [
              { createdAt: { lt: upToCreatedAt } },
              {
                createdAt: upToCreatedAt,
                id: { lte: upToMessageId },
              },
            ],
          },
        ],
      },
      data: {
        readAt,
      },
    });

    return result.count;
  }

  private toMessageRecord(row: {
    id: string;
    conversationId: string;
    senderId: string | null;
    senderType?: MessageSenderType;
    replyToMessageId?: string | null;
    replyTo?: {
      id: string;
      senderId: string | null;
      senderType: MessageSenderType;
      body: string;
      createdAt: Date;
    } | null;
    mediaType?: MessageMediaType;
    mediaKey?: string | null;
    mediaMimeType?: string | null;
    mediaSizeBytes?: number | null;
    mediaDurationMs?: number | null;
    body: string;
    readAt: Date | null;
    createdAt: Date;
  }): MessageRecord {
    const replyTo: MessageReplyPreviewRecord | null = row.replyTo
      ? {
          id: row.replyTo.id,
          senderId: row.replyTo.senderId,
          senderType: row.replyTo.senderType,
          body: row.replyTo.body,
          createdAt: row.replyTo.createdAt,
        }
      : null;
    return {
      id: row.id,
      conversationId: row.conversationId,
      senderId: row.senderId,
      senderType: row.senderType ?? (row.senderId ? 'USER' : 'AI_COMPANION'),
      replyToMessageId: row.replyToMessageId ?? null,
      replyTo,
      mediaType: row.mediaType ?? 'TEXT',
      mediaKey: row.mediaKey ?? null,
      mediaUrl: null,
      mediaMimeType: row.mediaMimeType ?? null,
      mediaSizeBytes: row.mediaSizeBytes ?? null,
      mediaDurationMs: row.mediaDurationMs ?? null,
      body: row.body,
      readAt: row.readAt,
      createdAt: row.createdAt,
    };
  }
}
