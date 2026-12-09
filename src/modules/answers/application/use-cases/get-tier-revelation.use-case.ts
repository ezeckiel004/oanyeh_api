import {
  AnswerJourneyNotFoundError,
  AnswerTierNotFoundError,
} from '../../domain/errors/answers.errors';
import { RevelationPolicy } from '../../domain/policies/revelation.policy';
import { IAnswersRepository } from '../../domain/ports/answers-repository.port';
import { normalizeUuid } from '../../domain/value-objects/answer-values.vo';
import { GetTierRevelationInput, TierRevelationOutput } from '../dtos/answers.dtos';
import { AnswersViewMapper } from '../mappers/answers-view.mapper';

export class GetTierRevelationUseCase {
  constructor(private readonly answersRepo: IAnswersRepository) {}

  async execute(input: GetTierRevelationInput): Promise<TierRevelationOutput> {
    const userId = normalizeUuid(input.userId);
    const journeyId = normalizeUuid(input.journeyId);
    const tierNumber = RevelationPolicy.assertValidTierNumber(input.tierNumber).value;

    const lookup = await this.answersRepo.findTierRevelationLookup(journeyId, tierNumber);
    if (!lookup) {
      throw new AnswerJourneyNotFoundError();
    }

    RevelationPolicy.assertParticipant(lookup.journey, userId);

    if (!lookup.tier) {
      throw new AnswerTierNotFoundError();
    }

    const projected = RevelationPolicy.projectTierRevelation(
      {
        journey: lookup.journey,
        tier: lookup.tier,
        nextTierStatus: lookup.nextTierStatus,
        questions: lookup.questions,
        answers: lookup.answers,
        participantAState: lookup.participantAState,
        participantBState: lookup.participantBState,
      },
      userId,
    );

    return AnswersViewMapper.toTierRevelationOutput(projected);
  }
}
