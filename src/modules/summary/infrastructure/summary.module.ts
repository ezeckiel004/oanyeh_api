import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../../shared/domain/ports/domain-event-bus.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PiiRedactingLogger } from '../../../shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { RedisService } from '../../../shared/infrastructure/redis/redis.service';
import { GenerateTierSummaryUseCase } from '../application/use-cases/generate-tier-summary.use-case';
import { GetTierSummaryUseCase } from '../application/use-cases/get-tier-summary.use-case';
import { IAiSummaryPort } from '../domain/ports/ai-summary.port';
import { ISummaryRepository } from '../domain/ports/summary-repository.port';
import { SummaryController } from '../presentation/controllers/summary.controller';
import { AnthropicSummaryAdapter } from './adapters/anthropic-summary.adapter';
import { GeminiSummaryAdapter } from './adapters/gemini-summary.adapter';
import { HeuristicSummaryAdapter } from './adapters/heuristic-summary.adapter';
import { OpenAiSummaryAdapter } from './adapters/openai-summary.adapter';
import { PrismaSummaryRepository } from './prisma/prisma-summary.repository';
import { SummaryDomainEventListener } from './processors/summary-domain-event.listener';
import { SummaryGenerationProcessor } from './processors/summary-generation.processor';
import { AI_SUMMARY_PORT, HEURISTIC_SUMMARY_PORT, SUMMARY_REPOSITORY } from './summary.tokens';

@Module({
  controllers: [SummaryController],
  providers: [
    {
      provide: SUMMARY_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaSummaryRepository(prisma),
    },
    {
      provide: HEURISTIC_SUMMARY_PORT,
      useFactory: () => new HeuristicSummaryAdapter(),
    },
    {
      provide: AI_SUMMARY_PORT,
      inject: [ConfigService, HEURISTIC_SUMMARY_PORT],
      useFactory: (
        configService: ConfigService<EnvConfig, true>,
        heuristicAdapter: HeuristicSummaryAdapter,
      ): IAiSummaryPort => {
        const provider = configService.get('AI_PROVIDER', { infer: true });
        const apiKey = (configService.get('AI_API_KEY', { infer: true }) ?? '').trim();
        const model = (configService.get('AI_MODEL', { infer: true }) ?? '').trim();

        if (apiKey.length === 0 || provider === 'heuristic') {
          return heuristicAdapter;
        }

        switch (provider) {
          case 'openai':
            return new OpenAiSummaryAdapter({ apiKey, model });
          case 'gemini':
            return new GeminiSummaryAdapter({ apiKey, model });
          case 'anthropic':
            return new AnthropicSummaryAdapter({ apiKey, model });
          default:
            return heuristicAdapter;
        }
      },
    },
    {
      provide: GetTierSummaryUseCase,
      inject: [SUMMARY_REPOSITORY, GenerateTierSummaryUseCase, CLOCK_PORT],
      useFactory: (
        summaryRepo: ISummaryRepository,
        generateTierSummaryUseCase: GenerateTierSummaryUseCase,
        clock: IClock,
      ) => new GetTierSummaryUseCase(summaryRepo, generateTierSummaryUseCase, clock),
    },
    {
      provide: GenerateTierSummaryUseCase,
      inject: [
        SUMMARY_REPOSITORY,
        AI_SUMMARY_PORT,
        HEURISTIC_SUMMARY_PORT,
        DOMAIN_EVENT_BUS,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        summaryRepo: ISummaryRepository,
        aiSummaryPort: IAiSummaryPort,
        heuristicSummaryPort: IAiSummaryPort,
        eventBus: IDomainEventBus,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new GenerateTierSummaryUseCase(
          summaryRepo,
          aiSummaryPort,
          heuristicSummaryPort,
          eventBus,
          clock,
          idGenerator,
        ),
    },
    {
      provide: SummaryGenerationProcessor,
      inject: [GenerateTierSummaryUseCase, PiiRedactingLogger, RedisService],
      useFactory: (
        generateTierSummaryUseCase: GenerateTierSummaryUseCase,
        logger: PiiRedactingLogger,
        redisService: RedisService,
      ): SummaryGenerationProcessor | null => {
        const client =
          typeof redisService?.getClient === 'function' ? redisService.getClient() : null;
        const hasLiveRedisClient =
          client !== null &&
          (typeof client.status !== 'string' || client.status === 'ready');
        if (!hasLiveRedisClient) {
          return null;
        }
        return new SummaryGenerationProcessor(generateTierSummaryUseCase, logger);
      },
    },
    SummaryDomainEventListener,
  ],
  exports: [
    SUMMARY_REPOSITORY,
    AI_SUMMARY_PORT,
    HEURISTIC_SUMMARY_PORT,
    GetTierSummaryUseCase,
    GenerateTierSummaryUseCase,
  ],
})
export class SummaryModule {}
