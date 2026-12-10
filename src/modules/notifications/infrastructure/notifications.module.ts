import { Module } from '@nestjs/common';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { HandlePushDomainEventsUseCase } from '../application/use-cases/handle-push-domain-events.use-case';
import { RegisterDevicePushTokenUseCase } from '../application/use-cases/register-device-push-token.use-case';
import { UnregisterDevicePushTokenUseCase } from '../application/use-cases/unregister-device-push-token.use-case';
import { IDevicePushTokenRepository } from '../domain/ports/device-push-token.repository.port';
import { INotificationContextReader } from '../domain/ports/notification-context-reader.port';
import { IPushSenderPort } from '../domain/ports/push-sender.port';
import { NotificationsController } from '../presentation/controllers/notifications.controller';
import { FcmPushSenderAdapter } from './adapters/fcm-push-sender.adapter';
import {
  DEVICE_PUSH_TOKEN_REPOSITORY,
  NOTIFICATION_CONTEXT_READER,
  PUSH_SENDER_PORT,
} from './notifications.tokens';
import { PrismaDevicePushTokenRepository } from './prisma/prisma-device-push-token.repository';
import { PrismaNotificationContextReader } from './prisma/prisma-notification-context.reader';
import { NotificationsDomainEventListener } from './processors/notifications-domain-event.listener';

@Module({
  controllers: [NotificationsController],
  providers: [
    {
      provide: DEVICE_PUSH_TOKEN_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaDevicePushTokenRepository(prisma),
    },
    {
      provide: NOTIFICATION_CONTEXT_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaNotificationContextReader(prisma),
    },
    FcmPushSenderAdapter,
    {
      provide: PUSH_SENDER_PORT,
      useExisting: FcmPushSenderAdapter,
    },
    {
      provide: RegisterDevicePushTokenUseCase,
      inject: [DEVICE_PUSH_TOKEN_REPOSITORY, CLOCK_PORT, ID_GENERATOR],
      useFactory: (
        tokenRepo: IDevicePushTokenRepository,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) => new RegisterDevicePushTokenUseCase(tokenRepo, clock, idGenerator),
    },
    {
      provide: UnregisterDevicePushTokenUseCase,
      inject: [DEVICE_PUSH_TOKEN_REPOSITORY],
      useFactory: (tokenRepo: IDevicePushTokenRepository) =>
        new UnregisterDevicePushTokenUseCase(tokenRepo),
    },
    {
      provide: HandlePushDomainEventsUseCase,
      inject: [DEVICE_PUSH_TOKEN_REPOSITORY, NOTIFICATION_CONTEXT_READER, PUSH_SENDER_PORT],
      useFactory: (
        tokenRepo: IDevicePushTokenRepository,
        contextReader: INotificationContextReader,
        pushSender: IPushSenderPort,
      ) => new HandlePushDomainEventsUseCase(tokenRepo, contextReader, pushSender),
    },
    NotificationsDomainEventListener,
  ],
  exports: [
    RegisterDevicePushTokenUseCase,
    UnregisterDevicePushTokenUseCase,
    HandlePushDomainEventsUseCase,
  ],
})
export class NotificationsModule {}
