import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IAvatarProcessorPort } from '../../domain/ports/avatar-processor.port';
import { IAvatarRepository } from '../../domain/ports/avatar.repository.port';

export interface UploadMyAvatarOutput {
  avatarUrl: string;
}

export class UploadMyAvatarUseCase {
  constructor(
    private readonly avatarRepo: IAvatarRepository,
    private readonly avatarProcessor: IAvatarProcessorPort,
    private readonly clock: IClock,
  ) {}

  async execute(input: { userId: string; rawBuffer: Buffer }): Promise<UploadMyAvatarOutput> {
    const userId = input.userId.trim().toLowerCase();
    const variants = await this.avatarProcessor.processAvatar(input.rawBuffer);
    const version = this.clock.now().getTime();
    const avatarUrl = `/api/v1/profile/avatar/${userId}?v=${version}`;

    await this.avatarRepo.upsertAvatar({
      userId,
      mimeType: variants.mimeType,
      clearImageData: variants.clearImageData,
      blurMediumData: variants.blurMediumData,
      blurStrongData: variants.blurStrongData,
      avatarUrl,
    });

    return { avatarUrl };
  }
}
