import { BullModule } from '@nestjs/bullmq';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import Redis from 'ioredis';
import { AdminModule } from './modules/admin/infrastructure/admin.module';
import { AnswersModule } from './modules/answers/infrastructure/answers.module';
import { AuthModule } from './modules/auth/infrastructure/auth.module';
import { ChatModule } from './modules/chat/infrastructure/chat.module';
import { JourneyModule } from './modules/journey/infrastructure/journey.module';
import { MatchingModule } from './modules/matching/infrastructure/matching.module';
import { NotificationsModule } from './modules/notifications/infrastructure/notifications.module';
import { ProfilesModule } from './modules/profiles/infrastructure/profiles.module';
import { SafetyModule } from './modules/safety/infrastructure/safety.module';
import { SummaryModule } from './modules/summary/infrastructure/summary.module';
import { EnvConfig } from './shared/config/env.schema';
import { JwtAccessGuard } from './shared/infrastructure/auth/jwt-access.guard';
import { RolesGuard } from './shared/infrastructure/auth/roles.guard';
import { GlobalExceptionFilter } from './shared/infrastructure/filters/global-exception.filter';
import { RequestIdMiddleware } from './shared/infrastructure/middleware/request-id.middleware';
import { RedisService } from './shared/infrastructure/redis/redis.service';
import { AppThrottlerGuard } from './shared/infrastructure/security/app-throttler.guard';
import { SharedModule } from './shared/infrastructure/shared.module';

@Module({
  imports: [
    SharedModule,
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    ...(process.env.NODE_ENV === 'test' ? [] : [ScheduleModule.forRoot()]),
    EventEmitterModule.forRoot(),
    BullModule.forRootAsync({
      inject: [ConfigService, RedisService],
      useFactory: (
        configService: ConfigService<EnvConfig, true>,
        redisService?: RedisService,
      ) => {
        const existingClient =
          redisService && typeof redisService.getClient === 'function'
            ? redisService.getClient()
            : null;
        if (existingClient) {
          return {
            connection: existingClient,
            skipWaitingForReady: true,
            skipVersionCheck: true,
          };
        }
        const password = configService.get('REDIS_PASSWORD', { infer: true });
        const lazyClient = new Redis({
          host: configService.get('REDIS_HOST', { infer: true }),
          port: configService.get('REDIS_PORT', { infer: true }),
          password: password || undefined,
          db: configService.get('REDIS_DB', { infer: true }),
          maxRetriesPerRequest: null,
          lazyConnect: true,
        });
        lazyClient.on('error', () => undefined);
        return {
          connection: lazyClient,
          skipWaitingForReady: true,
          skipVersionCheck: true,
        };
      },
    }),
    AuthModule,
    ProfilesModule,
    MatchingModule,
    JourneyModule,
    AnswersModule,
    SummaryModule,
    ChatModule,
    SafetyModule,
    AdminModule,
    NotificationsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAccessGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
