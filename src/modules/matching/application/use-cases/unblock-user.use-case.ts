import { BlockNotFoundError } from '../../domain/errors/matching.errors';
import { IUserBlockRepository } from '../../domain/ports/user-block.repository.port';
import { UnblockUserInput } from '../dtos/matching.dtos';

export class UnblockUserUseCase {
  constructor(private readonly userBlockRepo: IUserBlockRepository) {}

  async execute(input: UnblockUserInput): Promise<void> {
    const deleted = await this.userBlockRepo.deleteBlock(
      input.blockerUserId.trim().toLowerCase(),
      input.blockedUserId.trim().toLowerCase(),
    );

    if (!deleted) {
      throw new BlockNotFoundError();
    }
  }
}
