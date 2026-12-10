import { IClock } from '../../../../shared/domain/ports/clock.port';
import { JourneyNotFoundError, TierNotFoundError } from '../../domain/errors/journey.errors';
import { JourneyFaithModePolicy } from '../../domain/policies/journey-faith-mode.policy';
import { TierAccessPolicy } from '../../domain/policies/tier-access.policy';
import { IJourneyProfileReader } from '../../domain/ports/journey-profile-reader.port';
import { IJourneyRepository } from '../../domain/ports/journey.repository.port';
import { normalizeUuid } from '../../domain/value-objects/tier-number.vo';
import { GetTierDetailInput, TierDetailOutput } from '../dtos/journey.dtos';
import { JourneyViewMapper } from '../mappers/journey-view.mapper';
import { GenerateAdaptiveTierQuestionsUseCase } from './generate-adaptive-tier-questions.use-case';

export class GetTierDetailUseCase {
  constructor(
    private readonly journeyRepo: IJourneyRepository,
    private readonly profileReader: IJourneyProfileReader,
    private readonly clock: IClock = {
      now: () => new Date(),
      todayUtcDateString: () => new Date().toISOString().slice(0, 10),
    },
    private readonly generateAdaptiveQuestionsUseCase?: GenerateAdaptiveTierQuestionsUseCase,
  ) {}

  async execute(input: GetTierDetailInput): Promise<TierDetailOutput> {
    const userId = normalizeUuid(input.userId);
    const journeyId = normalizeUuid(input.journeyId);
    const tierNumber = TierAccessPolicy.assertValidTierNumber(input.tierNumber).value;

    let data = await this.journeyRepo.findTierWithQuestionsAndProgress(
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

    TierAccessPolicy.assertTierAccessible(data.tier, this.clock.now());

    if (
      data.tier.status === 'IN_PROGRESS' &&
      data.questions.length === 0 &&
      tierNumber > 1 &&
      this.generateAdaptiveQuestionsUseCase
    ) {
      await this.generateAdaptiveQuestionsUseCase.execute({
        journeyId,
        targetTierNumber: tierNumber,
      });
      const reloaded = await this.journeyRepo.findTierWithQuestionsAndProgress(
        journeyId,
        tierNumber,
        userId,
      );
      if (reloaded?.tier) {
        data = reloaded;
      }
    }

    let effectiveFaithMode = data.journey.faithMode;
    if (effectiveFaithMode === 'WITH_FAITH' && data.tier!.status !== 'COMPLETED') {
      const states = await this.profileReader.findParticipantStates([
        data.journey.participantAId,
        data.journey.participantBId,
      ]);
      effectiveFaithMode = JourneyFaithModePolicy.resolveEffectiveTierFaithMode(
        data.journey.faithMode,
        data.tier!.status,
        states.get(data.journey.participantAId),
        states.get(data.journey.participantBId),
      );
    }

    return JourneyViewMapper.toTierDetail(data, effectiveFaithMode);
  }
}
