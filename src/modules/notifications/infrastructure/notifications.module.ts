import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../../shared/infrastructure/redis/redis.service';
import { HandlePushDomainEventsUseCase } from '../application/use-cases/handle-push-domain-events.use-case';
import { RegisterDevicePushTokenUseCase } from '../application/use-cases/register-device-push-token.use-case';
import { SendJourneyTurnRemindersUseCase } from '../application/use-cases/send-journey-turn-reminders.use-case';
import { UnregisterDevicePushTokenUseCase } from '../application/use-cases/unregister-device-push-token.use-case';
import { IDevicePushTokenRepository } from '../domain/ports/device-push-token.repository.port';
import { IJourneyTurnReminderReader } from '../domain/ports/journey-turn-reminder-reader.port';
import { INotificationContextReader } from '../domain/ports/notification-context-reader.port';
import { IPushSenderPort } from '../domain/ports/push-sender.port';
import { IReminderCooldownStore } from '../domain/ports/reminder-cooldown-store.port';
import { NotificationsController } from '../presentation/controllers/notifications.controller';
import { FcmPushSenderAdapter } from './adapters/fcm-push-sender.adapter';
import { RedisReminderCooldownStoreAdapter } from './adapters/redis-reminder-cooldown-store.adapter';
import {
  DEVICE_PUSH_TOKEN_REPOSITORY,
  JOURNEY_TURN_REMINDER_READER,
  NOTIFICATION_CONTEXT_READER,
  PUSH_SENDER_PORT,
  REMINDER_COOLDOWN_STORE,
} from './notifications.tokens';
import { PrismaDevicePushTokenRepository } from './prisma/prisma-device-push-token.repository';
import { PrismaJourneyTurnReminderReader } from './prisma/prisma-journey-turn-reminder.reader';
import { PrismaNotificationContextReader } from './prisma/prisma-notification-context.reader';
import { JourneyReminderScheduler } from './processors/journey-reminder.scheduler';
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
      inject: [PrismaService, ConfigService],
      useFactory: (prisma: PrismaService, configService: ConfigService<EnvConfig, true>) =>
        new PrismaNotificationContextReader(prisma, configService),
    },
    {
      provide: JOURNEY_TURN_REMINDER_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaJourneyTurnReminderReader(prisma),
    },
    {
      provide: REMINDER_COOLDOWN_STORE,
      inject: [RedisService],
      useFactory: (redisService: RedisService) => new RedisReminderCooldownStoreAdapter(redisService),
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
    {
      provide: SendJourneyTurnRemindersUseCase,
      inject: [
        JOURNEY_TURN_REMINDER_READER,
        DEVICE_PUSH_TOKEN_REPOSITORY,
        REMINDER_COOLDOWN_STORE,
        PUSH_SENDER_PORT,
        CLOCK_PORT,
      ],
      useFactory: (
        reminderReader: IJourneyTurnReminderReader,
        tokenRepo: IDevicePushTokenRepository,
        cooldownStore: IReminderCooldownStore,
        pushSender: IPushSenderPort,
        clock: IClock,
      ) =>
        new SendJourneyTurnRemindersUseCase(
          reminderReader,
          tokenRepo,
          cooldownStore,
          pushSender,
          clock,
        ),
    },
    NotificationsDomainEventListener,
    JourneyReminderScheduler,
  ],
  exports: [
    RegisterDevicePushTokenUseCase,
    UnregisterDevicePushTokenUseCase,
    HandlePushDomainEventsUseCase,
    SendJourneyTurnRemindersUseCase,
  ],
})
export class NotificationsModule {}
