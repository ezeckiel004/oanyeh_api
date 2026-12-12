import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../shared/config/env.schema';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../../shared/domain/ports/domain-event-bus.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { BlockUserUseCase } from '../application/use-cases/block-user.use-case';
import { GetDailySuggestionsUseCase } from '../application/use-cases/get-daily-suggestions.use-case';
import { ListBlocksUseCase } from '../application/use-cases/list-blocks.use-case';
import { ListIncomingInterestsUseCase } from '../application/use-cases/list-incoming-interests.use-case';
import { ListMatchesUseCase } from '../application/use-cases/list-matches.use-case';
import { SearchProfilesUseCase } from '../application/use-cases/search-profiles.use-case';
import { SubmitDecisionUseCase } from '../application/use-cases/submit-decision.use-case';
import { UnblockUserUseCase } from '../application/use-cases/unblock-user.use-case';
import { UnmatchUseCase } from '../application/use-cases/unmatch.use-case';
import { DailyQuotaPolicy } from '../domain/policies/daily-quota.policy';
import { IDailySuggestionRepository } from '../domain/ports/daily-suggestion.repository.port';
import { IMatchDecisionRepository } from '../domain/ports/match-decision.repository.port';
import { IMatchRepository } from '../domain/ports/match.repository.port';
import { IMatchingProfileReader } from '../domain/ports/matching-profile-reader.port';
import { IMatchingUnitOfWork } from '../domain/ports/matching-unit-of-work.port';
import { IUserBlockRepository } from '../domain/ports/user-block.repository.port';
import { BlocksController } from '../presentation/controllers/blocks.controller';
import { MatchingController } from '../presentation/controllers/matching.controller';
import {
  DAILY_SUGGESTION_REPOSITORY,
  MATCHING_DAILY_LIMIT,
  MATCHING_DAILY_QUOTA_POLICY,
  MATCHING_PROFILE_READER,
  MATCHING_UNIT_OF_WORK,
  MATCH_DECISION_REPOSITORY,
  MATCH_REPOSITORY,
  USER_BLOCK_REPOSITORY,
} from './matching.tokens';
import { PrismaDailySuggestionRepository } from './prisma/prisma-daily-suggestion.repository';
import { PrismaMatchDecisionRepository } from './prisma/prisma-match-decision.repository';
import { PrismaMatchRepository } from './prisma/prisma-match.repository';
import { PrismaMatchingProfileReader } from './prisma/prisma-matching-profile.reader';
import { PrismaMatchingUnitOfWork } from './prisma/prisma-matching-unit-of-work';
import { PrismaUserBlockRepository } from './prisma/prisma-user-block.repository';

@Module({
  controllers: [MatchingController, BlocksController],
  providers: [
    {
      provide: MATCHING_DAILY_LIMIT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) =>
        configService.get('MATCHING_DAILY_SUGGESTION_LIMIT', { infer: true }),
    },
    {
      provide: MATCHING_DAILY_QUOTA_POLICY,
      inject: [MATCHING_DAILY_LIMIT],
      useFactory: (dailyLimit: number) => new DailyQuotaPolicy(dailyLimit),
    },
    {
      provide: MATCHING_PROFILE_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaMatchingProfileReader(prisma),
    },
    {
      provide: DAILY_SUGGESTION_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaDailySuggestionRepository(prisma),
    },
    {
      provide: MATCH_DECISION_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaMatchDecisionRepository(prisma),
    },
    {
      provide: MATCH_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaMatchRepository(prisma),
    },
    {
      provide: USER_BLOCK_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaUserBlockRepository(prisma),
    },
    {
      provide: MATCHING_UNIT_OF_WORK,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaMatchingUnitOfWork(prisma),
    },
    {
      provide: GetDailySuggestionsUseCase,
      inject: [
        MATCHING_PROFILE_READER,
        DAILY_SUGGESTION_REPOSITORY,
        MATCH_DECISION_REPOSITORY,
        MATCH_REPOSITORY,
        USER_BLOCK_REPOSITORY,
        MATCHING_DAILY_QUOTA_POLICY,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        profileReader: IMatchingProfileReader,
        dailySuggestionRepo: IDailySuggestionRepository,
        matchDecisionRepo: IMatchDecisionRepository,
        matchRepo: IMatchRepository,
        userBlockRepo: IUserBlockRepository,
        dailyQuotaPolicy: DailyQuotaPolicy,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new GetDailySuggestionsUseCase(
          profileReader,
          dailySuggestionRepo,
          matchDecisionRepo,
          matchRepo,
          userBlockRepo,
          dailyQuotaPolicy,
          clock,
          idGenerator,
        ),
    },
    {
      provide: SubmitDecisionUseCase,
      inject: [
        MATCHING_PROFILE_READER,
        DAILY_SUGGESTION_REPOSITORY,
        MATCH_DECISION_REPOSITORY,
        MATCH_REPOSITORY,
        USER_BLOCK_REPOSITORY,
        MATCHING_UNIT_OF_WORK,
        MATCHING_DAILY_QUOTA_POLICY,
        DOMAIN_EVENT_BUS,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        profileReader: IMatchingProfileReader,
        dailySuggestionRepo: IDailySuggestionRepository,
        matchDecisionRepo: IMatchDecisionRepository,
        matchRepo: IMatchRepository,
        userBlockRepo: IUserBlockRepository,
        unitOfWork: IMatchingUnitOfWork,
        dailyQuotaPolicy: DailyQuotaPolicy,
        eventBus: IDomainEventBus,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new SubmitDecisionUseCase(
          profileReader,
          dailySuggestionRepo,
          matchDecisionRepo,
          matchRepo,
          userBlockRepo,
          unitOfWork,
          dailyQuotaPolicy,
          eventBus,
          clock,
          idGenerator,
        ),
    },
    {
      provide: ListIncomingInterestsUseCase,
      inject: [
        MATCHING_PROFILE_READER,
        MATCH_DECISION_REPOSITORY,
        MATCH_REPOSITORY,
        USER_BLOCK_REPOSITORY,
        CLOCK_PORT,
      ],
      useFactory: (
        profileReader: IMatchingProfileReader,
        matchDecisionRepo: IMatchDecisionRepository,
        matchRepo: IMatchRepository,
        userBlockRepo: IUserBlockRepository,
        clock: IClock,
      ) =>
        new ListIncomingInterestsUseCase(
          profileReader,
          matchDecisionRepo,
          matchRepo,
          userBlockRepo,
          clock,
        ),
    },
    {
      provide: SearchProfilesUseCase,
      inject: [
        MATCHING_PROFILE_READER,
        MATCH_DECISION_REPOSITORY,
        MATCH_REPOSITORY,
        USER_BLOCK_REPOSITORY,
        CLOCK_PORT,
      ],
      useFactory: (
        profileReader: IMatchingProfileReader,
        matchDecisionRepo: IMatchDecisionRepository,
        matchRepo: IMatchRepository,
        userBlockRepo: IUserBlockRepository,
        clock: IClock,
      ) =>
        new SearchProfilesUseCase(
          profileReader,
          matchDecisionRepo,
          matchRepo,
          userBlockRepo,
          clock,
        ),
    },
    {
      provide: ListMatchesUseCase,
      inject: [MATCH_REPOSITORY, MATCHING_PROFILE_READER, CLOCK_PORT],
      useFactory: (
        matchRepo: IMatchRepository,
        profileReader: IMatchingProfileReader,
        clock: IClock,
      ) => new ListMatchesUseCase(matchRepo, profileReader, clock),
    },
    {
      provide: UnmatchUseCase,
      inject: [MATCH_REPOSITORY, MATCHING_UNIT_OF_WORK, DOMAIN_EVENT_BUS, CLOCK_PORT],
      useFactory: (
        matchRepo: IMatchRepository,
        unitOfWork: IMatchingUnitOfWork,
        eventBus: IDomainEventBus,
        clock: IClock,
      ) => new UnmatchUseCase(matchRepo, unitOfWork, eventBus, clock),
    },
    {
      provide: ListBlocksUseCase,
      inject: [USER_BLOCK_REPOSITORY],
      useFactory: (userBlockRepo: IUserBlockRepository) => new ListBlocksUseCase(userBlockRepo),
    },
    {
      provide: BlockUserUseCase,
      inject: [
        MATCHING_PROFILE_READER,
        USER_BLOCK_REPOSITORY,
        MATCHING_UNIT_OF_WORK,
        DOMAIN_EVENT_BUS,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        profileReader: IMatchingProfileReader,
        userBlockRepo: IUserBlockRepository,
        unitOfWork: IMatchingUnitOfWork,
        eventBus: IDomainEventBus,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) =>
        new BlockUserUseCase(
          profileReader,
          userBlockRepo,
          unitOfWork,
          eventBus,
          clock,
          idGenerator,
        ),
    },
    {
      provide: UnblockUserUseCase,
      inject: [USER_BLOCK_REPOSITORY],
      useFactory: (userBlockRepo: IUserBlockRepository) => new UnblockUserUseCase(userBlockRepo),
    },
  ],
  exports: [USER_BLOCK_REPOSITORY, MATCH_REPOSITORY, ListIncomingInterestsUseCase, SearchProfilesUseCase],
})
export class MatchingModule {}
