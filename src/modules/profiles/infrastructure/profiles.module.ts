import { Module } from '@nestjs/common';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { GetMyProfileUseCase } from '../application/use-cases/get-my-profile.use-case';
import { GetReferenceDataUseCase } from '../application/use-cases/get-reference-data.use-case';
import { ListConsentsUseCase } from '../application/use-cases/list-consents.use-case';
import { RecordConsentUseCase } from '../application/use-cases/record-consent.use-case';
import { UpsertMyProfileUseCase } from '../application/use-cases/upsert-my-profile.use-case';
import { IProfileConsentRepository } from '../domain/ports/profile-consent.repository.port';
import { IProfileUserReader } from '../domain/ports/profile-user-reader.port';
import { IProfilesUnitOfWork } from '../domain/ports/profiles-unit-of-work.port';
import { IUserProfileRepository } from '../domain/ports/user-profile.repository.port';
import { ProfilesController } from '../presentation/controllers/profiles.controller';
import { PrismaProfileConsentRepository } from './prisma/prisma-profile-consent.repository';
import { PrismaProfileUserReader } from './prisma/prisma-profile-user.reader';
import { PrismaProfilesUnitOfWork } from './prisma/prisma-profiles-unit-of-work';
import { PrismaUserProfileRepository } from './prisma/prisma-user-profile.repository';
import {
  PROFILES_UNIT_OF_WORK,
  PROFILE_CONSENT_REPOSITORY,
  PROFILE_USER_READER,
  USER_PROFILE_REPOSITORY,
} from './profiles.tokens';

@Module({
  controllers: [ProfilesController],
  providers: [
    {
      provide: USER_PROFILE_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaUserProfileRepository(prisma),
    },
    {
      provide: PROFILE_CONSENT_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaProfileConsentRepository(prisma),
    },
    {
      provide: PROFILE_USER_READER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaProfileUserReader(prisma),
    },
    {
      provide: PROFILES_UNIT_OF_WORK,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaProfilesUnitOfWork(prisma),
    },
    {
      provide: GetReferenceDataUseCase,
      useFactory: () => new GetReferenceDataUseCase(),
    },
    {
      provide: GetMyProfileUseCase,
      inject: [USER_PROFILE_REPOSITORY, PROFILE_USER_READER, CLOCK_PORT],
      useFactory: (
        profiles: IUserProfileRepository,
        userReader: IProfileUserReader,
        clock: IClock,
      ) => new GetMyProfileUseCase(profiles, userReader, clock),
    },
    {
      provide: UpsertMyProfileUseCase,
      inject: [
        USER_PROFILE_REPOSITORY,
        PROFILE_CONSENT_REPOSITORY,
        PROFILE_USER_READER,
        CLOCK_PORT,
      ],
      useFactory: (
        profiles: IUserProfileRepository,
        consents: IProfileConsentRepository,
        userReader: IProfileUserReader,
        clock: IClock,
      ) => new UpsertMyProfileUseCase(profiles, consents, userReader, clock),
    },
    {
      provide: ListConsentsUseCase,
      inject: [PROFILE_CONSENT_REPOSITORY],
      useFactory: (consents: IProfileConsentRepository) => new ListConsentsUseCase(consents),
    },
    {
      provide: RecordConsentUseCase,
      inject: [PROFILE_USER_READER, PROFILES_UNIT_OF_WORK, CLOCK_PORT, ID_GENERATOR],
      useFactory: (
        userReader: IProfileUserReader,
        unitOfWork: IProfilesUnitOfWork,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) => new RecordConsentUseCase(userReader, unitOfWork, clock, idGenerator),
    },
  ],
  exports: [USER_PROFILE_REPOSITORY, PROFILE_CONSENT_REPOSITORY, PROFILE_USER_READER],
})
export class ProfilesModule {}
