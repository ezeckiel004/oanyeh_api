import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { EnvConfig, validateEnv } from '../config/env.schema';
import { CLOCK_PORT } from '../domain/ports/clock.port';
import { DOMAIN_EVENT_BUS } from '../domain/ports/domain-event-bus.port';
import { ID_GENERATOR } from '../domain/ports/id-generator.port';
import { JwtAccessGuard } from './auth/jwt-access.guard';
import { RolesGuard } from './auth/roles.guard';
import { EventEmitterDomainEventBus } from './events/event-emitter-domain-event-bus';
import { GlobalExceptionFilter } from './filters/global-exception.filter';
import { HealthModule } from './health/health.module';
import { LlmJsonClient } from './ai/llm-json.client';
import { PiiRedactingLogger } from './logging/pii-redacting.logger';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { SystemClock } from './system/system-clock';
import { UuidIdGenerator } from './system/uuid-id-generator';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => ({
        secret: configService.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: {
          expiresIn: configService.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
        },
      }),
    }),
    PrismaModule,
    RedisModule,
    HealthModule,
  ],
  providers: [
    LlmJsonClient,
    PiiRedactingLogger,
    GlobalExceptionFilter,
    JwtAccessGuard,
    RolesGuard,
    {
      provide: DOMAIN_EVENT_BUS,
      useClass: EventEmitterDomainEventBus,
    },
    {
      provide: CLOCK_PORT,
      useClass: SystemClock,
    },
    {
      provide: ID_GENERATOR,
      useClass: UuidIdGenerator,
    },
  ],
  exports: [
    ConfigModule,
    JwtModule,
    PrismaModule,
    RedisModule,
    HealthModule,
    LlmJsonClient,
    PiiRedactingLogger,
    GlobalExceptionFilter,
    JwtAccessGuard,
    RolesGuard,
    DOMAIN_EVENT_BUS,
    CLOCK_PORT,
    ID_GENERATOR,
  ],
})
export class SharedModule {}
