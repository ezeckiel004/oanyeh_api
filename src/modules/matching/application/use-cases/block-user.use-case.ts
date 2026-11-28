import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { AccountBlockedEvent } from '../../../../shared/events/account.events';
import {
  SelfBlockNotAllowedError,
  TargetUserNotFoundError,
  UserAlreadyBlockedError,
} from '../../domain/errors/matching.errors';
import { IMatchingProfileReader } from '../../domain/ports/matching-profile-reader.port';
import { IMatchingUnitOfWork } from '../../domain/ports/matching-unit-of-work.port';
import { IUserBlockRepository } from '../../domain/ports/user-block.repository.port';
import { CanonicalUserPair } from '../../domain/value-objects/canonical-user-pair.vo';
import { BlockItemOutput, BlockUserInput } from '../dtos/matching.dtos';

export class BlockUserUseCase {
  constructor(
    private readonly profileReader: IMatchingProfileReader,
    private readonly userBlockRepo: IUserBlockRepository,
    private readonly unitOfWork: IMatchingUnitOfWork,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: BlockUserInput): Promise<BlockItemOutput> {
    const blockerUserId = input.blockerUserId.trim().toLowerCase();
    const blockedUserId = input.blockedUserId.trim().toLowerCase();

    if (blockerUserId === blockedUserId) {
      throw new SelfBlockNotAllowedError();
    }

    const pair = CanonicalUserPair.create(blockerUserId, blockedUserId);

    const [targetExists, targetProfile, existingBlock] = await Promise.all([
      this.profileReader.userExists(blockedUserId),
      this.profileReader.findProfileByUserId(blockedUserId),
      this.userBlockRepo.findBlock(blockerUserId, blockedUserId),
    ]);

    if (!targetExists) {
      throw new TargetUserNotFoundError();
    }

    if (existingBlock) {
      throw new UserAlreadyBlockedError();
    }

    const now = this.clock.now();
    const blockId = this.idGenerator.nextUuid();

    const { block, closedRelations } = await this.unitOfWork.runInTransaction(async (ctx) => {
      await ctx.lockUserPair(pair.userLowId, pair.userHighId);

      const doubleCheckBlock = await ctx.blocks.findBlock(blockerUserId, blockedUserId);
      if (doubleCheckBlock) {
        throw new UserAlreadyBlockedError();
      }

      return ctx.blocks.createBlockAndCloseRelations({
        id: blockId,
        blockerUserId,
        blockedUserId,
        createdAt: now,
      });
    });

    await this.eventBus.publish(
      new AccountBlockedEvent(
        {
          blockerUserId,
          blockedUserId,
          affectedMatchIds: closedRelations.affectedMatchIds,
          affectedJourneyIds: closedRelations.affectedJourneyIds,
          affectedConversationIds: closedRelations.affectedConversationIds,
        },
        undefined,
        now,
      ),
    );

    return {
      blockedUserId: block.blockedUserId,
      displayName: targetProfile?.displayName ?? 'Utilisateur',
      createdAt: block.createdAt.toISOString(),
    };
  }
}
