import { IUserBlockRepository } from '../../domain/ports/user-block.repository.port';
import { BlockListOutput, ListBlocksInput } from '../dtos/matching.dtos';

export class ListBlocksUseCase {
  constructor(private readonly userBlockRepo: IUserBlockRepository) {}

  async execute(input: ListBlocksInput): Promise<BlockListOutput> {
    const blocks = await this.userBlockRepo.findBlockedUsersByBlocker(input.userId);
    return {
      items: blocks.map((block) => ({
        blockedUserId: block.blockedUserId,
        displayName: block.blockedDisplayName ?? 'Utilisateur',
        createdAt: block.createdAt.toISOString(),
      })),
    };
  }
}
