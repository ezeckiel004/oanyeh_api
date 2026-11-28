import { IProfileConsentRepository } from './profile-consent.repository.port';
import { IUserProfileRepository } from './user-profile.repository.port';

export interface ProfilesTransactionContext {
  readonly profiles: IUserProfileRepository;
  readonly consents: IProfileConsentRepository;
}

export interface IProfilesUnitOfWork {
  runInTransaction<T>(work: (ctx: ProfilesTransactionContext) => Promise<T>): Promise<T>;
}
