import { ValidationDomainError } from '../../../../shared/domain/domain-error';
import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { ProfileConsent } from '../../domain/entities/profile-consent.entity';
import { ProfileUserNotFoundError } from '../../domain/errors/profile.errors';
import { ProfilePolicy } from '../../domain/policies/profile.policy';
import { IProfileUserReader } from '../../domain/ports/profile-user-reader.port';
import { IProfilesUnitOfWork } from '../../domain/ports/profiles-unit-of-work.port';
import { RecordConsentInput, UserConsentOutput } from '../dtos/profile.dtos';
import { ProfileMapper } from '../mappers/profile.mapper';

export class RecordConsentUseCase {
  constructor(
    private readonly userReader: IProfileUserReader,
    private readonly unitOfWork: IProfilesUnitOfWork,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(input: RecordConsentInput): Promise<UserConsentOutput> {
    const policyVersion = input.policyVersion.trim();
    if (policyVersion.length === 0 || policyVersion.length > 32) {
      throw new ValidationDomainError(
        'La version de politique doit contenir entre 1 et 32 caractères.',
      );
    }

    const user = await this.userReader.findById(input.userId);
    if (!user) {
      throw new ProfileUserNotFoundError();
    }

    const now = this.clock.now();

    const result = await this.unitOfWork.runInTransaction(async (ctx) => {
      if (input.granted) {
        await ctx.consents.revokeActiveByType(input.userId, input.consentType, now);
        return ctx.consents.create({
          id: this.idGenerator.nextUuid(),
          userId: input.userId,
          consentType: input.consentType,
          policyVersion,
          grantedAt: now,
          revokedAt: null,
        });
      }

      const existing = await ctx.consents.findByUserIdAndType(input.userId, input.consentType);
      await ctx.consents.revokeActiveByType(input.userId, input.consentType, now);

      // R3: Revoking spiritual data consent automatically resets faithPreference to WITHOUT_FAITH
      // without disabling isDiscoverable or blocking access.
      if (input.consentType === 'SENSITIVE_DATA_FAITH_AND_VALUES') {
        await ctx.profiles.resetFaithPreferenceToWithoutFaith(input.userId);
      } else if (ProfilePolicy.isMandatoryDiscoveryConsent(input.consentType)) {
        // R4: Discovery requires all mandatory consents active.
        await ctx.profiles.disableDiscoverable(input.userId);
      }

      const activeExisting = existing.find((item) => item.isActive);
      const target = activeExisting ?? existing[0];

      if (!target) {
        return ctx.consents.create({
          id: this.idGenerator.nextUuid(),
          userId: input.userId,
          consentType: input.consentType,
          policyVersion,
          grantedAt: now,
          revokedAt: now,
        });
      }

      return ProfileConsent.create({
        id: target.id,
        userId: target.userId,
        consentType: target.consentType,
        policyVersion: target.policyVersion,
        grantedAt: target.grantedAt,
        revokedAt: target.revokedAt ?? now,
      });
    });

    return ProfileMapper.toConsentOutput(result);
  }
}
