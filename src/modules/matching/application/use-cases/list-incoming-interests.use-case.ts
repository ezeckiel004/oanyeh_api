import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IMatchDecisionRepository } from '../../domain/ports/match-decision.repository.port';
import { IMatchRepository } from '../../domain/ports/match.repository.port';
import { IMatchingProfileReader } from '../../domain/ports/matching-profile-reader.port';
import { IUserBlockRepository } from '../../domain/ports/user-block.repository.port';
import {
  IncomingInterestItemOutput,
  IncomingInterestListOutput,
} from '../dtos/matching.dtos';
import { PublicPartnerProfileMapper } from '../mappers/public-partner-profile.mapper';

export class ListIncomingInterestsUseCase {
  constructor(
    private readonly profileReader: IMatchingProfileReader,
    private readonly matchDecisionRepo: IMatchDecisionRepository,
    private readonly matchRepo: IMatchRepository,
    private readonly userBlockRepo: IUserBlockRepository,
    private readonly clock: IClock,
  ) {}

  async execute(userId: string): Promise<IncomingInterestListOutput> {
    const caller = await this.profileReader.findProfileByUserId(userId);
    if (!caller) {
      return { items: [], total: 0 };
    }

    const [incomingDecisions, decidedTargetIds, matchedPartnerIds, blockedUserIds] =
      await Promise.all([
        this.matchDecisionRepo.findIncomingInterestedDecisions(userId),
        this.matchDecisionRepo.findDecidedTargetIds(userId),
        this.matchRepo.findMatchedPartnerIds(userId),
        this.userBlockRepo.findBidirectionalBlockedUserIds(userId),
      ]);

    const excludedIds = new Set<string>([
      userId,
      ...decidedTargetIds,
      ...matchedPartnerIds,
      ...blockedUserIds,
    ]);

    const pendingDecisions = incomingDecisions.filter(
      (decision) => !excludedIds.has(decision.fromUserId),
    );
    if (pendingDecisions.length === 0) {
      return { items: [], total: 0 };
    }

    const profilesById = await this.profileReader.findProfilesByUserIds(
      pendingDecisions.map((d) => d.fromUserId),
    );
    const nowUtc = this.clock.now();
    const items: IncomingInterestItemOutput[] = [];

    for (const decision of pendingDecisions) {
      const sender = profilesById.get(decision.fromUserId);
      if (!sender || sender.accountStatus !== 'ACTIVE' || !sender.isDiscoverable) {
        continue;
      }

      items.push({
        fromUserId: decision.fromUserId,
        mode: decision.mode,
        decidedAt: decision.decidedAt.toISOString(),
        profile: PublicPartnerProfileMapper.toSummary(caller, sender, nowUtc),
      });
    }

    return {
      items,
      total: items.length,
    };
  }
}
