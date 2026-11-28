import { IClock } from '../../../../shared/domain/ports/clock.port';
import { JourneyNotFoundError } from '../../domain/errors/journey.errors';
import { TierAccessPolicy } from '../../domain/policies/tier-access.policy';
import { IJourneyProfileReader } from '../../domain/ports/journey-profile-reader.port';
import { IJourneyRepository } from '../../domain/ports/journey.repository.port';
import { normalizeUuid } from '../../domain/value-objects/tier-number.vo';
import { GetJourneyDetailInput, JourneyDetailOutput } from '../dtos/journey.dtos';
import { JourneyViewMapper } from '../mappers/journey-view.mapper';

export class GetJourneyDetailUseCase {
  constructor(
    private readonly journeyRepo: IJourneyRepository,
    private readonly profileReader: IJourneyProfileReader,
    private readonly clock: IClock,
  ) {}

  async execute(input: GetJourneyDetailInput): Promise<JourneyDetailOutput> {
    const userId = normalizeUuid(input.userId);
    const journeyId = normalizeUuid(input.journeyId);

    const journeyWithTiers = await this.journeyRepo.findDetailById(journeyId);
    if (!journeyWithTiers) {
      throw new JourneyNotFoundError();
    }

    const { journey, tiers } = journeyWithTiers;
    TierAccessPolicy.assertParticipant(journey, userId);

    const partnerId = JourneyViewMapper.resolvePartnerId(journey, userId);
    const [profilesById, tierCounts] = await Promise.all([
      this.profileReader.findParticipantStates([userId, partnerId]),
      this.journeyRepo.findTierProgressCounts(journey.id, userId),
    ]);

    return JourneyViewMapper.toJourneyDetail(
      journey,
      tiers,
      tierCounts,
      profilesById.get(userId) ?? null,
      profilesById.get(partnerId) ?? null,
      partnerId,
      this.clock.now(),
    );
  }
}
