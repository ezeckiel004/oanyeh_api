import { IClock } from '../../../../shared/domain/ports/clock.port';
import { ProfileNotFoundError, ProfileUserNotFoundError } from '../../domain/errors/profile.errors';
import { IProfileUserReader } from '../../domain/ports/profile-user-reader.port';
import { IUserProfileRepository } from '../../domain/ports/user-profile.repository.port';
import { GetMyProfileInput, MyProfileOutput } from '../dtos/profile.dtos';
import { ProfileMapper } from '../mappers/profile.mapper';

export class GetMyProfileUseCase {
  constructor(
    private readonly profiles: IUserProfileRepository,
    private readonly userReader: IProfileUserReader,
    private readonly clock: IClock,
  ) {}

  async execute(input: GetMyProfileInput): Promise<MyProfileOutput> {
    const user = await this.userReader.findById(input.userId);
    if (!user) {
      throw new ProfileUserNotFoundError();
    }

    const profile = await this.profiles.findByUserId(input.userId);
    if (!profile) {
      throw new ProfileNotFoundError();
    }

    return ProfileMapper.toMyProfileOutput(profile, user.birthDate, this.clock.now());
  }
}
