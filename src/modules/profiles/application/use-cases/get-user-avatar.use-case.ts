import { NotFoundDomainError } from '../../../../shared/domain/domain-error';
import { AvatarClarity, IAvatarRepository } from '../../domain/ports/avatar.repository.port';

export interface GetUserAvatarOutput {
  mimeType: string;
  clarity: AvatarClarity;
  data: Buffer;
}

export class GetUserAvatarUseCase {
  constructor(private readonly avatarRepo: IAvatarRepository) {}

  async execute(input: {
    viewerUserId: string;
    targetUserId: string;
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

    const data =
      clarity === 'CLEAR'
        ? avatar.clearImageData
        : clarity === 'BLUR_MEDIUM'
          ? avatar.blurMediumData
          : avatar.blurStrongData;

    return {
      mimeType: avatar.mimeType,
      clarity,
      data,
    };
  }
}
