import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';
import { AccountStatusType } from '../../domain/entities/chat-types';
import { IChatUserStatusReader } from '../../domain/ports/chat-user-status-reader.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

export class PrismaChatUserStatusReader implements IChatUserStatusReader {
  constructor(private readonly prisma: PrismaService) {}

  async getUserStatus(rawUserId: string): Promise<AccountStatusType | null> {
    const userId = normalizeUuid(rawUserId);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });

    return user ? user.status : null;
  }
}
