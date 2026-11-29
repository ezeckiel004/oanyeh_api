import {
  buildPagePaginationMeta,
  normalizePagePagination,
} from '../../../../shared/domain/pagination';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IJourneyProfileReader } from '../../domain/ports/journey-profile-reader.port';
import { IJourneyRepository } from '../../domain/ports/journey.repository.port';
import { normalizeUuid } from '../../domain/value-objects/tier-number.vo';
import { JourneyListOutput, ListMyJourneysInput } from '../dtos/journey.dtos';
import { JourneyViewMapper } from '../mappers/journey-view.mapper';

export class ListMyJourneysUseCase {
  constructor(
    private readonly journeyRepo: IJourneyRepository,
    private readonly profileReader: IJourneyProfileReader,
    private readonly clock: IClock,
  ) {}

  async execute(input: ListMyJourneysInput): Promise<JourneyListOutput> {
    const userId = normalizeUuid(input.userId);
    const { page, limit } = normalizePagePagination(input.page, input.limit);
    const nowUtc = this.clock.now();

    const result = await this.journeyRepo.findJourneysForUser(userId, page, limit);
    const partnerIds = result.items.map((journey) =>
      JourneyViewMapper.resolvePartnerId(journey, userId),
    );
    const uniqueUserIds = Array.from(new Set([userId, ...partnerIds]));
    const profilesById = await this.profileReader.findParticipantStates(uniqueUserIds);
    const callerProfile = profilesById.get(userId) ?? null;

    const items = result.items.map((journey) => {
      const partnerId = JourneyViewMapper.resolvePartnerId(journey, userId);
      const partnerProfile = profilesById.get(partnerId) ?? null;
      return JourneyViewMapper.toListItem(
        journey,
        callerProfile,
        partnerProfile,
        partnerId,
        nowUtc,
      );
    });

    return {
      items,
      pagination: buildPagePaginationMeta(page, limit, result.total),
    };
  }
}
