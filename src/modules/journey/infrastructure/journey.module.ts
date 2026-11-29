import { Module } from '@nestjs/common';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PiiRedactingLogger } from '../../../shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { GetJourneyByMatchUseCase } from '../application/use-cases/get-journey-by-match.use-case';
import { GetJourneyDetailUseCase } from '../application/use-cases/get-journey-detail.use-case';
import { GetTierDetailUseCase } from '../application/use-cases/get-tier-detail.use-case';
import { InitializeJourneyUseCase } from '../application/use-cases/initialize-journey.use-case';
import { ListMyJourneysUseCase } from '../application/use-cases/list-my-journeys.use-case';
import { IJourneyProfileReader } from '../domain/ports/journey-profile-reader.port';
import { IJourneyQuestionRepository } from '../domain/ports/journey-question.repository.port';
import { IJourneyRepository } from '../domain/ports/journey.repository.port';
import { IJourneyUnitOfWork } from '../domain/ports/journey-unit-of-work.port';
import { JourneyController } from '../presentation/controllers/journey.controller';
import {
  JOURNEY_PROFILE_READER,
  JOURNEY_QUESTION_REPOSITORY,
  JOURNEY_REPOSITORY,
  JOURNEY_UNIT_OF_WORK,
} from './journey.tokens';
import { PrismaJourneyProfileReader } from './prisma/prisma-journey-profile.reader';
import { PrismaJourneyQuestionRepository } from './prisma/prisma-journey-question.repository';
import { PrismaJourneyUnitOfWork } from './prisma/prisma-journey-unit-of-work';
import { PrismaJourneyRepository } from './prisma/prisma-journey.repository';
import { MatchCreatedListener } from './processors/match-created.listener';

@Module({
  controllers: [JourneyController],
  providers: [
    {
      provide: JOURNEY_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaJourneyRepository(prisma),
    },
    {
      provide: JOURNEY_QUESTION_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaJourneyQuestionRepository(prisma),
    },
    {
      provide: JOURNEY_PROFILE_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaJourneyProfileReader(prisma),
    },
    {
      provide: JOURNEY_UNIT_OF_WORK,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaJourneyUnitOfWork(prisma),
    },
    {
      provide: InitializeJourneyUseCase,
      inject: [
        JOURNEY_REPOSITORY,
        JOURNEY_QUESTION_REPOSITORY,
        JOURNEY_PROFILE_READER,
        JOURNEY_UNIT_OF_WORK,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        journeyRepo: IJourneyRepository,
        questionRepo: IJourneyQuestionRepository,
        profileReader: IJourneyProfileReader,
        unitOfWork: IJourneyUnitOfWork,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new InitializeJourneyUseCase(
          journeyRepo,
          questionRepo,
          profileReader,
          unitOfWork,
          clock,
          idGenerator,
        ),
    },
    {
      provide: ListMyJourneysUseCase,
      inject: [JOURNEY_REPOSITORY, JOURNEY_PROFILE_READER, CLOCK_PORT],
      useFactory: (
        journeyRepo: IJourneyRepository,
        profileReader: IJourneyProfileReader,
        clock: IClock,
      ) => new ListMyJourneysUseCase(journeyRepo, profileReader, clock),
    },
    {
      provide: GetJourneyByMatchUseCase,
      inject: [JOURNEY_REPOSITORY, JOURNEY_PROFILE_READER, InitializeJourneyUseCase, CLOCK_PORT],
      useFactory: (
        journeyRepo: IJourneyRepository,
        profileReader: IJourneyProfileReader,
        initializeJourneyUseCase: InitializeJourneyUseCase,
        clock: IClock,
      ) =>
        new GetJourneyByMatchUseCase(journeyRepo, profileReader, initializeJourneyUseCase, clock),
    },
    {
      provide: GetJourneyDetailUseCase,
      inject: [JOURNEY_REPOSITORY, JOURNEY_PROFILE_READER, CLOCK_PORT],
      useFactory: (
        journeyRepo: IJourneyRepository,
        profileReader: IJourneyProfileReader,
        clock: IClock,
      ) => new GetJourneyDetailUseCase(journeyRepo, profileReader, clock),
    },
    {
      provide: GetTierDetailUseCase,
      inject: [JOURNEY_REPOSITORY, JOURNEY_PROFILE_READER],
      useFactory: (journeyRepo: IJourneyRepository, profileReader: IJourneyProfileReader) =>
        new GetTierDetailUseCase(journeyRepo, profileReader),
    },
    {
      provide: MatchCreatedListener,
      inject: [InitializeJourneyUseCase, PiiRedactingLogger],
      useFactory: (
        initializeJourneyUseCase: InitializeJourneyUseCase,
        logger: PiiRedactingLogger,
      ) => new MatchCreatedListener(initializeJourneyUseCase, logger),
    },
  ],
  exports: [JOURNEY_REPOSITORY, InitializeJourneyUseCase],
})
export class JourneyModule {}
