import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { JourneyStatusChangedEvent } from '../../../../shared/events/journey.events';
import { MatchUnmatchedEvent } from '../../../../shared/events/matching.events';
import {
  MatchBlockedError,
  MatchNotFoundError,
  MatchParticipantForbiddenError,
} from '../../domain/errors/matching.errors';
import { IMatchRepository } from '../../domain/ports/match.repository.port';
import { IMatchingUnitOfWork } from '../../domain/ports/matching-unit-of-work.port';
import { UnmatchInput } from '../dtos/matching.dtos';

export class UnmatchUseCase {
  constructor(
    private readonly matchRepo: IMatchRepository,
    private readonly unitOfWork: IMatchingUnitOfWork,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
  ) {}

  async execute(input: UnmatchInput): Promise<void> {
    const userId = input.userId.trim().toLowerCase();
    const matchId = input.matchId.trim().toLowerCase();

    const match = await this.matchRepo.findById(matchId);
    if (!match) {
      throw new MatchNotFoundError();
    }

    if (match.userLowId !== userId && match.userHighId !== userId) {
      throw new MatchParticipantForbiddenError();
    }

    if (match.status === 'BLOCKED') {
      throw new MatchBlockedError();
    }

    if (match.status === 'UNMATCHED') {
      return;
    }

    const now = this.clock.now();
    const result = await this.unitOfWork.runInTransaction(async (ctx) => {
      await ctx.lockUserPair(match.userLowId, match.userHighId);
      return ctx.matches.unmatchAndCloseRelations(matchId, userId, now);
    });

    if (!result.transitioned) {
      return;
    }

    await this.eventBus.publish(
      new MatchUnmatchedEvent(
        {
          matchId: result.match.id,
          userLowId: result.match.userLowId,
          userHighId: result.match.userHighId,
          closedById: userId,
          closedAt: now,
        },
        undefined,
        now,
      ),
    );

    if (result.closedJourney) {
      await this.eventBus.publish(
        new JourneyStatusChangedEvent(
          {
            journeyId: result.closedJourney.journeyId,
            participantAId: result.closedJourney.participantAId,
            participantBId: result.closedJourney.participantBId,
            status: 'UNMATCHED',
            changedAt: now,
          },
          undefined,
          now,
        ),
      );
    }
  }
}
