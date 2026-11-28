import { ProfileConsent } from '../../domain/entities/profile-consent.entity';
import { CONSENT_TYPES, ConsentType } from '../../domain/entities/profile-types';
import { IProfileConsentRepository } from '../../domain/ports/profile-consent.repository.port';
import { ConsentListOutput, ListConsentsInput } from '../dtos/profile.dtos';
import { ProfileMapper } from '../mappers/profile.mapper';

export class ListConsentsUseCase {
  constructor(private readonly consents: IProfileConsentRepository) {}

  async execute(input: ListConsentsInput): Promise<ConsentListOutput> {
    const records = await this.consents.findAllByUserId(input.userId);
    const latestByType = new Map<ConsentType, ProfileConsent>();

    for (const record of records) {
      const current = latestByType.get(record.consentType);
      if (!current || this.shouldReplace(current, record)) {
        latestByType.set(record.consentType, record);
      }
    }

    const items = CONSENT_TYPES.map((type) => latestByType.get(type))
      .filter((consent): consent is ProfileConsent => consent !== undefined)
      .map((consent) => ProfileMapper.toConsentOutput(consent));

    return { items };
  }

  private shouldReplace(current: ProfileConsent, candidate: ProfileConsent): boolean {
    if (candidate.isActive && !current.isActive) {
      return true;
    }
    if (!candidate.isActive && current.isActive) {
      return false;
    }
    const grantedDiff = candidate.grantedAt.getTime() - current.grantedAt.getTime();
    if (grantedDiff !== 0) {
      return grantedDiff > 0;
    }
    const currentRevoked = current.revokedAt?.getTime() ?? 0;
    const candidateRevoked = candidate.revokedAt?.getTime() ?? 0;
    return candidateRevoked >= currentRevoked;
  }
}
