import { IClock } from '../../../../shared/domain/ports/clock.port';
import { MatchCompatibilityPolicy } from '../../domain/policies/match-compatibility.policy';
import { IMatchDecisionRepository } from '../../domain/ports/match-decision.repository.port';
import { IMatchRepository } from '../../domain/ports/match.repository.port';
import { IMatchingProfileReader } from '../../domain/ports/matching-profile-reader.port';
import { IUserBlockRepository } from '../../domain/ports/user-block.repository.port';
import {
  SearchProfileItemOutput,
  SearchProfilesInput,
  SearchProfilesOutput,
} from '../dtos/matching.dtos';
import { PublicPartnerProfileMapper } from '../mappers/public-partner-profile.mapper';

export class SearchProfilesUseCase {
  static readonly MIN_QUERY_LENGTH = 2;
  static readonly DEFAULT_LIMIT = 15;
  static readonly MAX_LIMIT = 20;

  constructor(
    private readonly profileReader: IMatchingProfileReader,
    private readonly matchDecisionRepo: IMatchDecisionRepository,
    private readonly matchRepo: IMatchRepository,
    private readonly userBlockRepo: IUserBlockRepository,
    private readonly clock: IClock,
  ) {}

  async execute(input: SearchProfilesInput): Promise<SearchProfilesOutput> {
    const query = input.query.trim();
    if (query.length < SearchProfilesUseCase.MIN_QUERY_LENGTH) {
      return { items: [], total: 0 };
    }

    const caller = await this.profileReader.findProfileByUserId(input.userId);
    if (!caller || caller.accountStatus !== 'ACTIVE') {
      return { items: [], total: 0 };
    }

    const limit = Math.min(
      SearchProfilesUseCase.MAX_LIMIT,
      Math.max(1, input.limit ?? SearchProfilesUseCase.DEFAULT_LIMIT),
    );

    const [blockedIds, decidedTargetIds, incomingDecisions, activeMatches] = await Promise.all([
      this.userBlockRepo.findBidirectionalBlockedUserIds(input.userId),
      this.matchDecisionRepo.findDecidedTargetIds(input.userId),
      this.matchDecisionRepo.findIncomingInterestedDecisions(input.userId),
      this.matchRepo.findActiveMatchesForUser(input.userId, 1, 100),
    ]);

    const excludeIds = Array.from(new Set([input.userId, ...blockedIds]));
    const candidates = await this.profileReader.searchDiscoverableByDisplayName(
      query,
      excludeIds,
      limit,
    );
    if (candidates.length === 0) {
      return { items: [], total: 0 };
    }

    const nowUtc = this.clock.now();
    const decidedSet = new Set(decidedTargetIds);
    const incomingBySender = new Map(
      incomingDecisions.map((d) => [d.fromUserId, d]),
    );
    const matchByPartnerId = new Map(
      activeMatches.items.map((m) => [m.partnerProfile.userId, m]),
    );

    const items: SearchProfileItemOutput[] = [];
    for (const candidate of candidates) {
      if (MatchCompatibilityPolicy.resolveCompatibleModes(caller, candidate).length === 0) {
        continue;
      }

      const incoming = incomingBySender.get(candidate.userId);
      const activeMatch = matchByPartnerId.get(candidate.userId);

      items.push({
        profile: PublicPartnerProfileMapper.toSummary(caller, candidate, nowUtc),
        hasIncomingInterest: Boolean(incoming),
        incomingMode: incoming?.mode ?? null,
        alreadyDecided: decidedSet.has(candidate.userId),
        alreadyMatched: Boolean(activeMatch),
        matchId: activeMatch?.match.id ?? null,
        journeyId: activeMatch?.journeyId ?? null,
        conversationId: activeMatch?.conversationId ?? null,
      });
    }

    return {
      items,
      total: items.length,
    };
  }
}
