import { NotFoundDomainError } from '../../../../shared/domain/domain-error';
import { IAvatarProcessorPort } from '../../domain/ports/avatar-processor.port';
import { AvatarClarity, IAvatarRepository } from '../../domain/ports/avatar.repository.port';

export interface GetUserAvatarOutput {
  mimeType: string;
  clarity: AvatarClarity;
  data: Buffer;
}

export class GetUserAvatarUseCase {
  constructor(
    private readonly avatarRepo: IAvatarRepository,
    private readonly avatarProcessor?: IAvatarProcessorPort,
  ) {}

  async execute(input: {
    viewerUserId: string;
    targetUserId: string;
    format?: 'webp' | 'jpeg';
  }): Promise<GetUserAvatarOutput> {
    const targetUserId = input.targetUserId.trim().toLowerCase();
    const avatar = await this.avatarRepo.findAvatarByUserId(targetUserId);
    if (!avatar) {
      throw new NotFoundDomainError('Aucune photo disponible pour ce profil.');
    }

    const clarity = await this.avatarRepo.resolveViewerClarityForTarget(
      input.viewerUserId,
      targetUserId,
    );

    const rawVariant =
      clarity === 'CLEAR'
        ? avatar.clearImageData
        : clarity === 'BLUR_MEDIUM'
          ? avatar.blurMediumData
          : avatar.blurStrongData;

    if (input.format === 'jpeg' && this.avatarProcessor?.toNotificationJpeg) {
      const jpegData = await this.avatarProcessor.toNotificationJpeg(rawVariant);
      return {
        mimeType: 'image/jpeg',
        clarity,
        data: jpegData,
      };
    }

    return {
      mimeType: avatar.mimeType,
      clarity,
      data: rawVariant,
    };
  }
}
