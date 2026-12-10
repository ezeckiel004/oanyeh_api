import { IClock } from '../../../../shared/domain/ports/clock.port';
import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import {
  DevicePushPlatformType,
  normalizeNotificationUuid,
} from '../../domain/entities/notification-types';
import { InvalidDevicePushTokenError } from '../../domain/errors/notifications.errors';
import { IDevicePushTokenRepository } from '../../domain/ports/device-push-token.repository.port';

export interface RegisterDevicePushTokenCommand {
  userId: string;
  token: string;
  platform: DevicePushPlatformType;
}

export interface RegisterDevicePushTokenResult {
  registered: true;
  platform: DevicePushPlatformType;
}

export class RegisterDevicePushTokenUseCase {
  constructor(
    private readonly tokenRepo: IDevicePushTokenRepository,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(command: RegisterDevicePushTokenCommand): Promise<RegisterDevicePushTokenResult> {
    const trimmedToken = typeof command.token === 'string' ? command.token.trim() : '';
    if (trimmedToken.length < 20 || trimmedToken.length > 4096 || /\s/.test(trimmedToken)) {
      throw new InvalidDevicePushTokenError();
    }

    const userId = normalizeNotificationUuid(command.userId);
    await this.tokenRepo.upsertToken({
      id: this.idGenerator.nextUuid(),
      userId,
      token: trimmedToken,
      platform: command.platform,
      now: this.clock.now(),
    });

    return {
      registered: true,
      platform: command.platform,
    };
  }
}
