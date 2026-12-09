import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { MessageRecord } from '../../domain/entities/chat-types';
import { CursorPosition } from '../../domain/policies/cursor-pagination.policy';
import { CreateMessageData, IMessageRepository } from '../../domain/ports/message.repository.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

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
    });

    return row ? this.toMessageRecord(row) : null;
  }

  async create(data: CreateMessageData): Promise<MessageRecord> {
    const row = await this.prisma.message.create({
      data: {
        id: normalizeUuid(data.id),
        conversationId: normalizeUuid(data.conversationId),
        senderId: normalizeUuid(data.senderId),
        body: data.body,
        createdAt: data.createdAt,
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
        senderId: { not: readerId },
        readAt: null,
        OR: [
          { createdAt: { lt: upToCreatedAt } },
          {
            createdAt: upToCreatedAt,
            id: { lte: upToMessageId },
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
    senderId: string;
    body: string;
    readAt: Date | null;
    createdAt: Date;
  }): MessageRecord {
    return {
      id: row.id,
      conversationId: row.conversationId,
      senderId: row.senderId,
      body: row.body,
      readAt: row.readAt,
      createdAt: row.createdAt,
    };
  }
}
