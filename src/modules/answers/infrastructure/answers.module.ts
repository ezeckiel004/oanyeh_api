import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Queue } from 'bullmq';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../../shared/domain/ports/domain-event-bus.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PiiRedactingLogger } from '../../../shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { QUEUE_NAMES } from '../../../shared/infrastructure/queues/queue-names';
import { RedisService } from '../../../shared/infrastructure/redis/redis.service';
import { GetTierRevelationUseCase } from '../application/use-cases/get-tier-revelation.use-case';
import { SubmitAnswerUseCase } from '../application/use-cases/submit-answer.use-case';
import { IAnswersRepository } from '../domain/ports/answers-repository.port';
import { IAnswersUnitOfWork } from '../domain/ports/answers-unit-of-work.port';
import { ISummaryJobProducer } from '../domain/ports/summary-job-producer.port';
import { AnswersController } from '../presentation/controllers/answers.controller';
import { BullMqSummaryJobProducer } from './adapters/bullmq-summary-job.producer';
import { ANSWERS_REPOSITORY, ANSWERS_UNIT_OF_WORK, SUMMARY_JOB_PRODUCER } from './answers.tokens';
import { PrismaAnswersUnitOfWork } from './prisma/prisma-answers-unit-of-work';
import { PrismaAnswersRepository } from './prisma/prisma-answers.repository';

@Module({
  imports: [
    BullModule.registerQueue({
      name: QUEUE_NAMES.SUMMARY_GENERATION,
    }),
  ],
  controllers: [AnswersController],
  providers: [
    {
      provide: ANSWERS_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaAnswersRepository(prisma),
    },
    {
      provide: ANSWERS_UNIT_OF_WORK,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaAnswersUnitOfWork(prisma),
    },
    {
      provide: SUMMARY_JOB_PRODUCER,
      inject: [getQueueToken(QUEUE_NAMES.SUMMARY_GENERATION), PiiRedactingLogger, RedisService],
      useFactory: (summaryQueue: Queue, logger: PiiRedactingLogger, redisService: RedisService) =>
        new BullMqSummaryJobProducer(summaryQueue, logger, redisService),
    },
    {
      provide: SubmitAnswerUseCase,
      inject: [
        ANSWERS_UNIT_OF_WORK,
        SUMMARY_JOB_PRODUCER,
        DOMAIN_EVENT_BUS,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        unitOfWork: IAnswersUnitOfWork,
        summaryJobProducer: ISummaryJobProducer,
        eventBus: IDomainEventBus,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) => new SubmitAnswerUseCase(unitOfWork, summaryJobProducer, eventBus, clock, idGenerator),
    },
    {
      provide: GetTierRevelationUseCase,
      inject: [ANSWERS_REPOSITORY, CLOCK_PORT],
      useFactory: (answersRepo: IAnswersRepository, clock: IClock) =>
        new GetTierRevelationUseCase(answersRepo, clock),
    },
  ],
  exports: [ANSWERS_REPOSITORY, SubmitAnswerUseCase, GetTierRevelationUseCase],
})
export class AnswersModule {}
