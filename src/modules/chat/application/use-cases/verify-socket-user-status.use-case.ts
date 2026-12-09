import { AccountStatusType } from '../../domain/entities/chat-types';
import { IChatUserStatusReader } from '../../domain/ports/chat-user-status-reader.port';
import { normalizeUuid } from '../../domain/value-objects/uuid.vo';

export class VerifySocketUserStatusUseCase {
  constructor(private readonly userStatusReader: IChatUserStatusReader) {}

  async execute(rawUserId: string): Promise<AccountStatusType | null> {
    const userId = normalizeUuid(rawUserId);
    return this.userStatusReader.getUserStatus(userId);
  }
}
