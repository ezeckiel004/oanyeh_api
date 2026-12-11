import { IClock } from '../../../../shared/domain/ports/clock.port';
import {
  SummaryJourneyNotFoundError,
  SummaryTierNotFoundError,
} from '../../domain/errors/summary.errors';
import { SummaryAccessPolicy } from '../../domain/policies/summary-access.policy';
import { ISummaryRepository } from '../../domain/ports/summary-repository.port';
import { normalizeUuid } from '../../domain/value-objects/summary-values.vo';
import { GetTierSummaryInput, TierSummaryOutput } from '../dtos/summary.dtos';
import { SummaryViewMapper } from '../mappers/summary-view.mapper';
import { GenerateTierSummaryUseCase } from './generate-tier-summary.use-case';

const STALE_PENDING_THRESHOLD_MS = 15_000;

export class GetTierSummaryUseCase {
  private readonly inFlightGenerations = new Set<string>();

  constructor(
    private readonly summaryRepository: ISummaryRepository,
    private readonly generateTierSummaryUseCase?: GenerateTierSummaryUseCase,
    private readonly clock?: IClock,
  ) {}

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

    const isPending = !lookup.summary || lookup.summary.status === 'PENDING';
    const completedAt = lookup.tier.completedAt;
    const isStale =
      completedAt !== null &&
      this.clock !== undefined &&
      this.clock.now().getTime() - completedAt.getTime() >= STALE_PENDING_THRESHOLD_MS;

    const generationKey = `${lookup.journey.id}:${lookup.tier.tierNumber}`;
    if (
      isPending &&
      isStale &&
      this.generateTierSummaryUseCase &&
      !this.inFlightGenerations.has(generationKey)
    ) {
      this.inFlightGenerations.add(generationKey);
      try {
        const outcome = await this.generateTierSummaryUseCase.execute({
          journeyId: lookup.journey.id,
          tierNumber: lookup.tier.tierNumber,
        });
        if (outcome.summary) {
          return SummaryViewMapper.toTierSummaryOutput(
            lookup.journey.id,
            lookup.tier.tierNumber,
            outcome.summary,
          );
        }
      } catch {
        // Fall through and return the existing summary state cleanly.
      } finally {
        this.inFlightGenerations.delete(generationKey);
      }
    }

    return SummaryViewMapper.toTierSummaryOutput(
      lookup.journey.id,
      lookup.tier.tierNumber,
      lookup.summary,
    );
  }
}
