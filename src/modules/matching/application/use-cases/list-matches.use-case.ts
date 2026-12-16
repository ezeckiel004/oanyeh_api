import {
  buildPagePaginationMeta,
  normalizePagePagination,
} from '../../../../shared/domain/pagination';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IMatchRepository } from '../../domain/ports/match.repository.port';
import { IMatchingProfileReader } from '../../domain/ports/matching-profile-reader.port';
import { ListMatchesInput, MatchItemOutput, MatchListOutput } from '../dtos/matching.dtos';
import { PublicPartnerProfileMapper } from '../mappers/public-partner-profile.mapper';

export class ListMatchesUseCase {
  constructor(
    private readonly matchRepo: IMatchRepository,
    private readonly profileReader: IMatchingProfileReader,
    private readonly clock: IClock,
  ) {}

  async execute(input: ListMatchesInput): Promise<MatchListOutput> {
    const { page, limit } = normalizePagePagination(input.page, input.limit);
    const nowUtc = this.clock.now();

    const [callerProfile, result] = await Promise.all([
      this.profileReader.findProfileByUserId(input.userId),
      this.matchRepo.findActiveMatchesForUser(input.userId, page, limit, nowUtc),
    ]);

    const items: MatchItemOutput[] = result.items.map((row) => ({
      matchId: row.match.id,
      journeyId: row.journeyId,
      conversationId: row.conversationId,
      hasPendingJourneyTurn: row.hasPendingJourneyTurn,
      effectiveMode: row.match.effectiveMode,
      status: row.match.status,
      matchedAt: row.match.matchedAt.toISOString(),
      partner: PublicPartnerProfileMapper.toSummary(callerProfile, row.partnerProfile, nowUtc),
    }));

    return {
      items,
      pagination: buildPagePaginationMeta(page, limit, result.total),
    };
  }
}
