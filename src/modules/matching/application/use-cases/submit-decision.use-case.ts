import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import {
  InterestReceivedEvent,
  MatchCreatedEvent,
} from '../../../../shared/events/matching.events';
import {
  AlreadyDecidedError,
  AlreadyMatchedError,
  DiscoverableProfileRequiredError,
  SelfDecisionNotAllowedError,
  TargetNotInDailySuggestionsError,
  TargetProfileUnavailableError,
  UserBlockedInteractionError,
} from '../../domain/errors/matching.errors';
import { DailyQuotaPolicy } from '../../domain/policies/daily-quota.policy';
import { MatchCompatibilityPolicy } from '../../domain/policies/match-compatibility.policy';
import { IDailySuggestionRepository } from '../../domain/ports/daily-suggestion.repository.port';
import { IMatchDecisionRepository } from '../../domain/ports/match-decision.repository.port';
import { IMatchRepository } from '../../domain/ports/match.repository.port';
import { IMatchingProfileReader } from '../../domain/ports/matching-profile-reader.port';
import { IMatchingUnitOfWork } from '../../domain/ports/matching-unit-of-work.port';
import { IUserBlockRepository } from '../../domain/ports/user-block.repository.port';
import { CanonicalUserPair } from '../../domain/value-objects/canonical-user-pair.vo';
import { SubmitDecisionInput, SubmitDecisionOutput } from '../dtos/matching.dtos';

export class SubmitDecisionUseCase {
  constructor(
    private readonly profileReader: IMatchingProfileReader,
    private readonly dailySuggestionRepo: IDailySuggestionRepository,
    private readonly matchDecisionRepo: IMatchDecisionRepository,
    private readonly matchRepo: IMatchRepository,
    private readonly userBlockRepo: IUserBlockRepository,
    private readonly unitOfWork: IMatchingUnitOfWork,
    private readonly dailyQuotaPolicy: DailyQuotaPolicy,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: SubmitDecisionInput): Promise<SubmitDecisionOutput> {
    const userId = input.userId.trim().toLowerCase();
    const targetUserId = input.targetUserId.trim().toLowerCase();

    if (userId === targetUserId) {
      throw new SelfDecisionNotAllowedError();
    }

    const caller = await this.profileReader.findProfileByUserId(userId);
    if (!caller || caller.accountStatus !== 'ACTIVE' || !caller.isDiscoverable) {
      throw new DiscoverableProfileRequiredError();
    }

    const isBlocked = await this.userBlockRepo.isBlockedEitherWay(userId, targetUserId);
    if (isBlocked) {
      throw new UserBlockedInteractionError();
    }

    const pair = CanonicalUserPair.create(userId, targetUserId);
    const [existingMatch, existingDecision] = await Promise.all([
      this.matchRepo.findByPair(pair.userLowId, pair.userHighId),
      this.matchDecisionRepo.findDecision(userId, targetUserId),
    ]);

    if (existingMatch && existingMatch.status === 'ACTIVE') {
      throw new AlreadyMatchedError();
    }
    if (existingDecision) {
      throw new AlreadyDecidedError();
    }

    const utcDateString = this.clock.todayUtcDateString();
    const dayBounds = DailyQuotaPolicy.toUtcDayBounds(utcDateString);
    const [decisionsTodayCount, isSuggestedToday, incomingFromTarget] = await Promise.all([
      this.matchDecisionRepo.countDecisionsInRange(
        userId,
        dayBounds.dayStart,
        dayBounds.dayEnd,
      ),
      this.dailySuggestionRepo.hasSuggestionForDate(
        userId,
        targetUserId,
        dayBounds.suggestionDate,
      ),
      this.matchDecisionRepo.findDecision(targetUserId, userId),
    ]);
    const hasIncomingInterest = incomingFromTarget?.decision === 'INTERESTED';

    if (!hasIncomingInterest) {
      this.dailyQuotaPolicy.assertCanSubmitDecision(decisionsTodayCount);
    }
    if (!isSuggestedToday && !hasIncomingInterest && !input.fromSearch) {
      throw new TargetNotInDailySuggestionsError();
    }

    const target = await this.profileReader.findProfileByUserId(targetUserId);
    if (!target || target.accountStatus !== 'ACTIVE' || !target.isDiscoverable) {
      throw new TargetProfileUnavailableError();
    }

    MatchCompatibilityPolicy.assertDecisionModeCompatible(caller, target, input.mode);

    const now = this.clock.now();
    const decisionId = this.idGenerator.nextUuid();
    const candidateMatchId = this.idGenerator.nextUuid();
    const candidateConversationId = this.idGenerator.nextUuid();

    const txResult = await this.unitOfWork.runInTransaction(async (ctx) => {
      await ctx.lockUserPair(pair.userLowId, pair.userHighId);

      const doubleCheckBlocked = await ctx.blocks.isBlockedEitherWay(userId, targetUserId);
      if (doubleCheckBlocked) {
        throw new UserBlockedInteractionError();
      }

      const doubleCheckMatch = await ctx.matches.findByPair(pair.userLowId, pair.userHighId);
      if (doubleCheckMatch && doubleCheckMatch.status === 'ACTIVE') {
        throw new AlreadyMatchedError();
      }
      if (doubleCheckMatch && doubleCheckMatch.status === 'BLOCKED') {
        throw new UserBlockedInteractionError();
      }

      const doubleCheckDecision = await ctx.decisions.findDecision(userId, targetUserId);
      if (doubleCheckDecision) {
        throw new AlreadyDecidedError();
      }

      if (!hasIncomingInterest) {
        const txDecisionsTodayCount = await ctx.decisions.countDecisionsInRange(
          userId,
          dayBounds.dayStart,
          dayBounds.dayEnd,
        );
        this.dailyQuotaPolicy.assertCanSubmitDecision(txDecisionsTodayCount);
      }

      await ctx.decisions.createDecision({
        id: decisionId,
        fromUserId: userId,
        toUserId: targetUserId,
        decision: input.decision,
        mode: input.mode,
        decidedAt: now,
      });

      if (input.decision !== 'INTERESTED') {
        return {
          isMutualMatch: false as const,
          matchId: null,
          conversationId: null,
          effectiveMode: null,
        };
      }

      const reciprocal = await ctx.decisions.findDecision(targetUserId, userId);
      const effectiveMode =
        reciprocal && reciprocal.decision === 'INTERESTED'
          ? MatchCompatibilityPolicy.resolveMutualEffectiveMode(
              caller,
              target,
              input.mode,
              reciprocal.mode,
            )
          : null;
      if (!effectiveMode) {
        return {
          isMutualMatch: false as const,
          matchId: null,
          conversationId: null,
          effectiveMode: null,
        };
      }

      const created = await ctx.matches.createMatchWithConversation({
        matchId: candidateMatchId,
        conversationId: candidateConversationId,
        userLowId: pair.userLowId,
        userHighId: pair.userHighId,
        effectiveMode,
        matchedAt: now,
      });

      return {
        isMutualMatch: true as const,
        matchId: created.match.id,
        conversationId: created.conversationId,
        effectiveMode,
      };
    });

    if (!txResult.isMutualMatch) {
      if (input.decision === 'INTERESTED') {
        await this.eventBus.publish(
          new InterestReceivedEvent(
            {
              fromUserId: userId,
              toUserId: targetUserId,
              mode: input.mode,
              decidedAt: now,
            },
            undefined,
            now,
          ),
        );
      }

      return {
        decision: input.decision,
        isMutualMatch: false,
        matchId: null,
        journeyId: null,
        conversationId: null,
      };
    }

    await this.eventBus.publish(
      new MatchCreatedEvent(
        {
          matchId: txResult.matchId,
          userLowId: pair.userLowId,
          userHighId: pair.userHighId,
          effectiveMode: txResult.effectiveMode,
          matchedAt: now,
        },
        undefined,
        now,
      ),
    );

    const journeyId = await this.matchRepo.findJourneyIdByMatchId(txResult.matchId);

    return {
      decision: input.decision,
      isMutualMatch: true,
      matchId: txResult.matchId,
      journeyId,
      conversationId: txResult.conversationId,
    };
  }
}
