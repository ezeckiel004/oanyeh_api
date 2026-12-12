import {
  buildPagePaginationMeta,
  normalizePagePagination,
} from '../../../../shared/domain/pagination';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { DailySuggestionRecord } from '../../domain/entities/matching-types';
import { DiscoverableProfileRequiredError } from '../../domain/errors/matching.errors';
import { DailyQuotaPolicy } from '../../domain/policies/daily-quota.policy';
import { MatchCompatibilityPolicy } from '../../domain/policies/match-compatibility.policy';
import {
  CreateDailySuggestionData,
  IDailySuggestionRepository,
} from '../../domain/ports/daily-suggestion.repository.port';
import { IMatchDecisionRepository } from '../../domain/ports/match-decision.repository.port';
import { IMatchRepository } from '../../domain/ports/match.repository.port';
import { IMatchingProfileReader } from '../../domain/ports/matching-profile-reader.port';
import { IUserBlockRepository } from '../../domain/ports/user-block.repository.port';
import {
  DailySuggestionItemOutput,
  DailySuggestionsOutput,
  GetDailySuggestionsInput,
} from '../dtos/matching.dtos';
import { PublicPartnerProfileMapper } from '../mappers/public-partner-profile.mapper';

export class GetDailySuggestionsUseCase {
  constructor(
    private readonly profileReader: IMatchingProfileReader,
    private readonly dailySuggestionRepo: IDailySuggestionRepository,
    private readonly matchDecisionRepo: IMatchDecisionRepository,
    private readonly matchRepo: IMatchRepository,
    private readonly userBlockRepo: IUserBlockRepository,
    private readonly dailyQuotaPolicy: DailyQuotaPolicy,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: GetDailySuggestionsInput): Promise<DailySuggestionsOutput> {
    const caller = await this.profileReader.findProfileByUserId(input.userId);
    if (!caller || caller.accountStatus !== 'ACTIVE' || !caller.isDiscoverable) {
      throw new DiscoverableProfileRequiredError();
    }

    const locationFilter = MatchCompatibilityPolicy.resolveLocationFilter(
      caller,
      input.locationMode,
      input.radiusKm,
    );

    const nowUtc = this.clock.now();
    const suggestionDateUtc = this.clock.todayUtcDateString();
    const dayBounds = DailyQuotaPolicy.toUtcDayBounds(suggestionDateUtc);

    let suggestions = await this.dailySuggestionRepo.findForUserAndDate(
      input.userId,
      dayBounds.suggestionDate,
    );

    const [blockedUserIds, decidedTargetIds, decisionsTodayCount, incomingDecisions] =
      await Promise.all([
        this.userBlockRepo.findBidirectionalBlockedUserIds(input.userId),
        this.matchDecisionRepo.findDecidedTargetIds(input.userId),
        this.matchDecisionRepo.countDecisionsInRange(
          input.userId,
          dayBounds.dayStart,
          dayBounds.dayEnd,
        ),
        this.matchDecisionRepo.findIncomingInterestedDecisions(input.userId),
      ]);

    const incomingUserIds = new Set(incomingDecisions.map((d) => d.fromUserId));

    const remainingSlots = this.dailyQuotaPolicy.computeRemainingSlots(suggestions.length);
    if (remainingSlots > 0) {
      const matchedPartnerIds = await this.matchRepo.findMatchedPartnerIds(input.userId);
      const excludeUserIds = Array.from(
        new Set([
          input.userId,
          ...blockedUserIds,
          ...decidedTargetIds,
          ...matchedPartnerIds,
          ...suggestions.map((s) => s.suggestedUserId),
        ]),
      );

      // R3 invariant: SQL pre-filtering NEVER filters on faithPreference.
      const relationshipModes =
        caller.relationshipMode === 'DATING'
          ? ['DATING', 'BOTH']
          : caller.relationshipMode === 'FRIENDSHIP'
            ? ['FRIENDSHIP', 'BOTH']
            : undefined;
      const candidates = await this.profileReader.findDiscoverableCandidates(excludeUserIds, {
        countryCode:
          locationFilter.locationMode === 'COUNTRY' ? caller.countryCode : undefined,
        relationshipModes,
        take: 200,
      });
      const ranked = MatchCompatibilityPolicy.rankAndTagCandidates(
        caller,
        candidates,
        locationFilter,
        nowUtc,
        incomingUserIds,
      ).slice(0, remainingSlots);

      if (ranked.length > 0) {
        const maxRank = suggestions.reduce((max, s) => Math.max(max, s.rank), 0);
        const newSuggestions: CreateDailySuggestionData[] = ranked.map((item, idx) => ({
          id: this.idGenerator.nextUuid(),
          userId: input.userId,
          suggestedUserId: item.candidate.userId,
          suggestionDateUtc: dayBounds.suggestionDate,
          rank: maxRank + idx + 1,
          reasonTags: item.reasonTags,
          createdAt: nowUtc,
        }));

        await this.dailySuggestionRepo.createMany(newSuggestions);
        suggestions = await this.dailySuggestionRepo.findForUserAndDate(
          input.userId,
          dayBounds.suggestionDate,
        );
      }
    }

    const visibleItems = await this.buildVisibleItems(
      caller,
      suggestions,
      blockedUserIds,
      decidedTargetIds,
      incomingUserIds,
      locationFilter.locationMode === 'RADIUS' ? locationFilter : null,
      nowUtc,
    );

    const { page, limit } = normalizePagePagination(input.page, input.limit);
    const pagedItems = visibleItems.slice((page - 1) * limit, page * limit);
    const pagination = buildPagePaginationMeta(page, limit, visibleItems.length);

    return {
      suggestionDateUtc,
      dailyLimit: this.dailyQuotaPolicy.getDailyLimit(),
      remainingQuota: this.dailyQuotaPolicy.computeRemainingQuota(decisionsTodayCount),
      items: pagedItems,
      pagination,
    };
  }

  private async buildVisibleItems(
    caller: Awaited<ReturnType<IMatchingProfileReader['findProfileByUserId']>>,
    suggestions: readonly DailySuggestionRecord[],
    blockedUserIds: readonly string[],
    decidedTargetIds: readonly string[],
    incomingUserIds: ReadonlySet<string>,
    radiusFilter: ReturnType<typeof MatchCompatibilityPolicy.resolveLocationFilter> | null,
    nowUtc: Date,
  ): Promise<DailySuggestionItemOutput[]> {
    if (!caller || suggestions.length === 0) {
      return [];
    }

    const blockedSet = new Set(blockedUserIds);
    const decidedSet = new Set(decidedTargetIds);
    const targetIds = suggestions.map((s) => s.suggestedUserId).filter((id) => !blockedSet.has(id));

    if (targetIds.length === 0) {
      return [];
    }

    const profilesById = await this.profileReader.findProfilesByUserIds(targetIds);
    const visibleItems: DailySuggestionItemOutput[] = [];

    for (const suggestion of suggestions) {
      if (blockedSet.has(suggestion.suggestedUserId)) {
        continue;
      }

      const partner = profilesById.get(suggestion.suggestedUserId);
      if (!partner || partner.accountStatus !== 'ACTIVE' || !partner.isDiscoverable) {
        continue;
      }

      if (
        radiusFilter &&
        !MatchCompatibilityPolicy.matchesLocation(caller, partner, radiusFilter)
      ) {
        continue;
      }

      const hasIncomingInterest = incomingUserIds.has(suggestion.suggestedUserId);
      const reasonTags = hasIncomingInterest
        ? [
            'INCOMING_INTEREST',
            ...suggestion.reasonTags.filter((tag) => tag !== 'INCOMING_INTEREST'),
          ]
        : [...suggestion.reasonTags];

      visibleItems.push({
        suggestionId: suggestion.id,
        rank: suggestion.rank,
        reasonTags,
        hasIncomingInterest,
        decided: decidedSet.has(suggestion.suggestedUserId),
        profile: PublicPartnerProfileMapper.toSummary(caller, partner, nowUtc),
      });
    }

    visibleItems.sort((a, b) => {
      if (a.hasIncomingInterest !== b.hasIncomingInterest) {
        return a.hasIncomingInterest ? -1 : 1;
      }
      return a.rank - b.rank;
    });

    return visibleItems;
  }
}
