import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { ChatUnitOfWorkContext, IChatUnitOfWork } from '../../domain/ports/chat-unit-of-work.port';
import { PrismaConversationRepository } from './prisma-conversation.repository';
import { PrismaMessageRepository } from './prisma-message.repository';

export class PrismaChatUnitOfWork implements IChatUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async runInTransaction<T>(work: (ctx: ChatUnitOfWorkContext) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        const ctx: ChatUnitOfWorkContext = {
          conversations: new PrismaConversationRepository(tx),
          messages: new PrismaMessageRepository(tx),
        };
        return work(ctx);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      },
    );
  }
}
