import { normalizeNotificationUuid } from '../../domain/entities/notification-types';
import { InvalidDevicePushTokenError } from '../../domain/errors/notifications.errors';
import { IDevicePushTokenRepository } from '../../domain/ports/device-push-token.repository.port';

export interface UnregisterDevicePushTokenCommand {
  userId: string;
  token: string;
}

export class UnregisterDevicePushTokenUseCase {
  constructor(private readonly tokenRepo: IDevicePushTokenRepository) {}

  async execute(command: UnregisterDevicePushTokenCommand): Promise<void> {
    const trimmedToken = typeof command.token === 'string' ? command.token.trim() : '';
    if (trimmedToken.length < 20 || trimmedToken.length > 4096 || /\s/.test(trimmedToken)) {
      throw new InvalidDevicePushTokenError();
    }

    const userId = normalizeNotificationUuid(command.userId);
    await this.tokenRepo.deleteTokenForUser(userId, trimmedToken);
  }
}
