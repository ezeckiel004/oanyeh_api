import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../../../shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import {
  JourneyPartnerAnsweredEvent,
  JourneyTierRevealedEvent,
} from '../../../../shared/events/journey.events';
import { RevelationPolicy } from '../../domain/policies/revelation.policy';
import { IAnswersUnitOfWork } from '../../domain/ports/answers-unit-of-work.port';
import { ISummaryJobProducer } from '../../domain/ports/summary-job-producer.port';
import { normalizeUuid } from '../../domain/value-objects/answer-values.vo';
import { SubmitAnswerInput, SubmitAnswerOutput } from '../dtos/answers.dtos';
import { AnswersViewMapper } from '../mappers/answers-view.mapper';

export class SubmitAnswerUseCase {
  constructor(
    private readonly unitOfWork: IAnswersUnitOfWork,
    private readonly summaryJobProducer: ISummaryJobProducer,
    private readonly eventBus: IDomainEventBus,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: SubmitAnswerInput): Promise<SubmitAnswerOutput> {
    const userId = normalizeUuid(input.userId);
    const journeyId = normalizeUuid(input.journeyId);
    const journeyQuestionId = normalizeUuid(input.journeyQuestionId);
    const tierNumber = RevelationPolicy.assertValidTierNumber(input.tierNumber).value;
    const submittedAt = this.clock.now();

    const outcome = await this.unitOfWork.submitAnswerInTransaction({
      journeyId,
      tierNumber,
      journeyQuestionId,
      authorUserId: userId,
      answerId: this.idGenerator.nextUuid(),
      summaryId: this.idGenerator.nextUuid(),
      selectedOptionKey: input.selectedOptionKey ?? null,
      textResponse: input.textResponse ?? null,
      submittedAt,
    });

    if (outcome.justRevealed) {
      if (outcome.summaryId) {
        await this.summaryJobProducer.enqueueGenerateTierSummary({
          journeyId: outcome.journeyId,
          tierNumber: outcome.tierNumber,
          tierProgressId: outcome.tierProgressId,
          summaryId: outcome.summaryId,
          correlationId: input.correlationId,
        });
      }

      const revealedAt = outcome.revealedAt ?? submittedAt;
      await this.eventBus.publish(
        new JourneyTierRevealedEvent(
          {
            journeyId: outcome.journeyId,
            tierNumber: outcome.tierNumber,
            participantAId: outcome.participantAId,
            participantBId: outcome.participantBId,
            unlockedTierNumber: outcome.unlockedTierNumber,
            journeyCompleted: outcome.journeyCompleted,
            revealedAt,
          },
          input.correlationId,
          revealedAt,
        ),
      );
    } else {
      await this.eventBus.publish(
        new JourneyPartnerAnsweredEvent(
          {
            journeyId: outcome.journeyId,
            tierNumber: outcome.tierNumber,
            actorUserId: userId,
            partnerUserId: outcome.partnerUserId,
            actorAnsweredCount: outcome.myAnsweredCount,
            totalQuestions: outcome.totalQuestions,
            actorCompletedTier: outcome.myAnsweredCount >= outcome.totalQuestions,
          },
          input.correlationId,
          submittedAt,
        ),
      );
    }

    return AnswersViewMapper.toSubmitAnswerOutput(outcome);
  }
}
