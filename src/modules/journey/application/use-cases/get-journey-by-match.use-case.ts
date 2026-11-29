import { IClock } from '../../../../shared/domain/ports/clock.port';
import {
  JourneyNotFoundError,
  MatchNotFoundForJourneyError,
} from '../../domain/errors/journey.errors';
import { TierAccessPolicy } from '../../domain/policies/tier-access.policy';
import { IJourneyProfileReader } from '../../domain/ports/journey-profile-reader.port';
import { IJourneyRepository } from '../../domain/ports/journey.repository.port';
import { normalizeUuid } from '../../domain/value-objects/tier-number.vo';
import { GetJourneyByMatchInput, JourneyDetailOutput } from '../dtos/journey.dtos';
import { JourneyViewMapper } from '../mappers/journey-view.mapper';
import { InitializeJourneyUseCase } from './initialize-journey.use-case';

export class GetJourneyByMatchUseCase {
  constructor(
    private readonly journeyRepo: IJourneyRepository,
    private readonly profileReader: IJourneyProfileReader,
    private readonly initializeJourneyUseCase: InitializeJourneyUseCase,
    private readonly clock: IClock,
  ) {}

  async execute(input: GetJourneyByMatchInput): Promise<JourneyDetailOutput> {
    const userId = normalizeUuid(input.userId);
    const matchId = normalizeUuid(input.matchId);

    let journeyWithTiers = await this.journeyRepo.findDetailByMatchId(matchId);

    if (!journeyWithTiers) {
      const match = await this.profileReader.findMatchById(matchId);
      if (!match) {
        throw new MatchNotFoundForJourneyError();
      }

      TierAccessPolicy.assertParticipant(
        { participantAId: match.userLowId, participantBId: match.userHighId },
        userId,
      );

      if (match.status !== 'ACTIVE') {
        throw new JourneyNotFoundError();
      }

      await this.initializeJourneyUseCase.execute({ matchId });
      journeyWithTiers = await this.journeyRepo.findDetailByMatchId(matchId);
      if (!journeyWithTiers) {
        throw new JourneyNotFoundError();
      }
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
