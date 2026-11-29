import { AccountStatusType } from '../entities/chat-types';

export interface IChatUserStatusReader {
  getUserStatus(userId: string): Promise<AccountStatusType | null>;
}
