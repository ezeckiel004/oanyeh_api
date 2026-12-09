import {
  SummaryJourneyNotFoundError,
  SummaryTierNotFoundError,
} from '../../domain/errors/summary.errors';
import { SummaryAccessPolicy } from '../../domain/policies/summary-access.policy';
import { ISummaryRepository } from '../../domain/ports/summary-repository.port';
import { normalizeUuid } from '../../domain/value-objects/summary-values.vo';
import { GetTierSummaryInput, TierSummaryOutput } from '../dtos/summary.dtos';
import { SummaryViewMapper } from '../mappers/summary-view.mapper';

export class GetTierSummaryUseCase {
  constructor(private readonly summaryRepository: ISummaryRepository) {}

  async execute(input: GetTierSummaryInput): Promise<TierSummaryOutput> {
    const userId = normalizeUuid(input.userId);
    const journeyId = normalizeUuid(input.journeyId);
    const tierNumber = SummaryAccessPolicy.assertValidTierNumber(input.tierNumber).value;

    const lookup = await this.summaryRepository.findTierSummaryLookup(journeyId, tierNumber);
    if (!lookup) {
      throw new SummaryJourneyNotFoundError();
    }

    SummaryAccessPolicy.assertParticipant(lookup.journey, userId);

    if (!lookup.tier) {
      throw new SummaryTierNotFoundError();
    }

    // R1: Summary cannot be read before both participants have completed the tier.
    SummaryAccessPolicy.assertTierRevealed(lookup.tier);

    return SummaryViewMapper.toTierSummaryOutput(
      lookup.journey.id,
      lookup.tier.tierNumber,
      lookup.summary,
    );
  }
}
