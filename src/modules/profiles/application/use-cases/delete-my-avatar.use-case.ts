import { IAvatarRepository } from '../../domain/ports/avatar.repository.port';

export class DeleteMyAvatarUseCase {
  constructor(private readonly avatarRepo: IAvatarRepository) {}

  async execute(userId: string): Promise<void> {
    await this.avatarRepo.deleteAvatar(userId.trim().toLowerCase());
  }
}
