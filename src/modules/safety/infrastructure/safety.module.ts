import { Module } from '@nestjs/common';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../../shared/domain/ports/domain-event-bus.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { CreateReportUseCase } from '../application/use-cases/create-report.use-case';
import { DeleteAccountUseCase } from '../application/use-cases/delete-account.use-case';
import { ExportMyDataUseCase } from '../application/use-cases/export-my-data.use-case';
import { IPasswordVerifierPort } from '../domain/ports/password-verifier.port';
import { ISafetyAccountRepository } from '../domain/ports/safety-account.repository.port';
import { ISafetyDataExportRepository } from '../domain/ports/safety-data-export.repository.port';
import { ISafetyReportRepository } from '../domain/ports/safety-report.repository.port';
import { ISafetyUnitOfWork } from '../domain/ports/safety-unit-of-work.port';
import { SafetyController } from '../presentation/controllers/safety.controller';
import { ScryptPasswordVerifierAdapter } from './adapters/scrypt-password-verifier.adapter';
import { PrismaSafetyAccountRepository } from './prisma/prisma-safety-account.repository';
import { PrismaSafetyDataExportRepository } from './prisma/prisma-safety-data-export.repository';
import { PrismaSafetyReportRepository } from './prisma/prisma-safety-report.repository';
import { PrismaSafetyUnitOfWork } from './prisma/prisma-safety-unit-of-work';
import {
  PASSWORD_VERIFIER_PORT,
  SAFETY_ACCOUNT_REPOSITORY,
  SAFETY_DATA_EXPORT_REPOSITORY,
  SAFETY_REPORT_REPOSITORY,
  SAFETY_UNIT_OF_WORK,
} from './safety.tokens';

@Module({
  controllers: [SafetyController],
  providers: [
    {
      provide: SAFETY_REPORT_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaSafetyReportRepository(prisma),
    },
    {
      provide: SAFETY_DATA_EXPORT_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaSafetyDataExportRepository(prisma),
    },
    {
      provide: SAFETY_ACCOUNT_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaSafetyAccountRepository(prisma),
    },
    {
      provide: SAFETY_UNIT_OF_WORK,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaSafetyUnitOfWork(prisma),
    },
    {
      provide: PASSWORD_VERIFIER_PORT,
      useFactory: () => new ScryptPasswordVerifierAdapter(),
    },
    {
      provide: CreateReportUseCase,
      inject: [
        SAFETY_REPORT_REPOSITORY,
        SAFETY_UNIT_OF_WORK,
        DOMAIN_EVENT_BUS,
        CLOCK_PORT,
        ID_GENERATOR,
      ],
      useFactory: (
        reportRepository: ISafetyReportRepository,
        unitOfWork: ISafetyUnitOfWork,
        eventBus: IDomainEventBus,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) => new CreateReportUseCase(reportRepository, unitOfWork, eventBus, clock, idGenerator),
    },
    {
      provide: ExportMyDataUseCase,
      inject: [SAFETY_DATA_EXPORT_REPOSITORY, CLOCK_PORT],
      useFactory: (dataExportRepository: ISafetyDataExportRepository, clock: IClock) =>
        new ExportMyDataUseCase(dataExportRepository, clock),
    },
    {
      provide: DeleteAccountUseCase,
      inject: [
        SAFETY_ACCOUNT_REPOSITORY,
        SAFETY_UNIT_OF_WORK,
        PASSWORD_VERIFIER_PORT,
        DOMAIN_EVENT_BUS,
        CLOCK_PORT,
      ],
      useFactory: (
        accountRepository: ISafetyAccountRepository,
        unitOfWork: ISafetyUnitOfWork,
        passwordVerifier: IPasswordVerifierPort,
        eventBus: IDomainEventBus,
        clock: IClock,
      ) =>
        new DeleteAccountUseCase(accountRepository, unitOfWork, passwordVerifier, eventBus, clock),
    },
  ],
  exports: [
    SAFETY_REPORT_REPOSITORY,
    SAFETY_DATA_EXPORT_REPOSITORY,
    SAFETY_ACCOUNT_REPOSITORY,
    PASSWORD_VERIFIER_PORT,
  ],
})
export class SafetyModule {}
