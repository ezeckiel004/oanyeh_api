import { BullModule } from '@nestjs/bullmq';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AdminModule } from './modules/admin/infrastructure/admin.module';
import { AnswersModule } from './modules/answers/infrastructure/answers.module';
import { AuthModule } from './modules/auth/infrastructure/auth.module';
import { ChatModule } from './modules/chat/infrastructure/chat.module';
import { JourneyModule } from './modules/journey/infrastructure/journey.module';
import { MatchingModule } from './modules/matching/infrastructure/matching.module';
import { ProfilesModule } from './modules/profiles/infrastructure/profiles.module';
import { SafetyModule } from './modules/safety/infrastructure/safety.module';
import { SummaryModule } from './modules/summary/infrastructure/summary.module';
import { EnvConfig } from './shared/config/env.schema';
import { JwtAccessGuard } from './shared/infrastructure/auth/jwt-access.guard';
import { RolesGuard } from './shared/infrastructure/auth/roles.guard';
import { GlobalExceptionFilter } from './shared/infrastructure/filters/global-exception.filter';
import { RequestIdMiddleware } from './shared/infrastructure/middleware/request-id.middleware';
import { SharedModule } from './shared/infrastructure/shared.module';

@Module({
  imports: [
    SharedModule,
    EventEmitterModule.forRoot(),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => {
        const password = configService.get('REDIS_PASSWORD', { infer: true });
        return {
          connection: {
            host: configService.get('REDIS_HOST', { infer: true }),
            port: configService.get('REDIS_PORT', { infer: true }),
            password: password || undefined,
            db: configService.get('REDIS_DB', { infer: true }),
            maxRetriesPerRequest: null,
            lazyConnect: true,
          },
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
  ],
  providers: [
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
