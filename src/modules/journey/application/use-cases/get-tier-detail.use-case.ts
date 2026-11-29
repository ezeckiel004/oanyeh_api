import { JourneyNotFoundError, TierNotFoundError } from '../../domain/errors/journey.errors';
import { JourneyFaithModePolicy } from '../../domain/policies/journey-faith-mode.policy';
import { TierAccessPolicy } from '../../domain/policies/tier-access.policy';
import { IJourneyProfileReader } from '../../domain/ports/journey-profile-reader.port';
import { IJourneyRepository } from '../../domain/ports/journey.repository.port';
import { normalizeUuid } from '../../domain/value-objects/tier-number.vo';
import { GetTierDetailInput, TierDetailOutput } from '../dtos/journey.dtos';
import { JourneyViewMapper } from '../mappers/journey-view.mapper';

export class GetTierDetailUseCase {
  constructor(
    private readonly journeyRepo: IJourneyRepository,
    private readonly profileReader: IJourneyProfileReader,
  ) {}

  async execute(input: GetTierDetailInput): Promise<TierDetailOutput> {
    const userId = normalizeUuid(input.userId);
    const journeyId = normalizeUuid(input.journeyId);
    const tierNumber = TierAccessPolicy.assertValidTierNumber(input.tierNumber).value;

    const data = await this.journeyRepo.findTierWithQuestionsAndProgress(
      journeyId,
      tierNumber,
      userId,
    );
    if (!data) {
      throw new JourneyNotFoundError();
    }

    TierAccessPolicy.assertParticipant(data.journey, userId);

    if (!data.tier) {
      throw new TierNotFoundError();
    }

    TierAccessPolicy.assertTierAccessible(data.tier);

    let effectiveFaithMode = data.journey.faithMode;
    if (effectiveFaithMode === 'WITH_FAITH' && data.tier.status !== 'COMPLETED') {
      const states = await this.profileReader.findParticipantStates([
        data.journey.participantAId,
        data.journey.participantBId,
      ]);
      effectiveFaithMode = JourneyFaithModePolicy.resolveEffectiveTierFaithMode(
        data.journey.faithMode,
        data.tier.status,
        states.get(data.journey.participantAId),
        states.get(data.journey.participantBId),
      );
    }

    return JourneyViewMapper.toTierDetail(data, effectiveFaithMode);
  }
}
