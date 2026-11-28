import { ClosedBlockRelationsResult, UserBlockRecord } from '../entities/matching-types';

export interface CreateUserBlockData {
  id: string;
  blockerUserId: string;
  blockedUserId: string;
  createdAt: Date;
}

export interface IUserBlockRepository {
  isBlockedEitherWay(userAId: string, userBId: string): Promise<boolean>;
  findBidirectionalBlockedUserIds(userId: string): Promise<string[]>;
  findBlockedUsersByBlocker(blockerUserId: string): Promise<UserBlockRecord[]>;
  findBlock(blockerUserId: string, blockedUserId: string): Promise<UserBlockRecord | null>;
  createBlockAndCloseRelations(data: CreateUserBlockData): Promise<{
    block: UserBlockRecord;
    closedRelations: ClosedBlockRelationsResult;
  }>;
  deleteBlock(blockerUserId: string, blockedUserId: string): Promise<boolean>;
}
