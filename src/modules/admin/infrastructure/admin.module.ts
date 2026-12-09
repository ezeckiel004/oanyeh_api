import { Module } from '@nestjs/common';
import { CLOCK_PORT, IClock } from '../../../shared/domain/ports/clock.port';
import {
  DOMAIN_EVENT_BUS,
  IDomainEventBus,
} from '../../../shared/domain/ports/domain-event-bus.port';
import { ID_GENERATOR, IIdGenerator } from '../../../shared/domain/ports/id-generator.port';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { CreateQuestionUseCase } from '../application/use-cases/create-question.use-case';
import { GetReportDetailUseCase } from '../application/use-cases/get-report-detail.use-case';
import { ListQuestionsUseCase } from '../application/use-cases/list-questions.use-case';
import { ListReportsUseCase } from '../application/use-cases/list-reports.use-case';
import { ResolveReportUseCase } from '../application/use-cases/resolve-report.use-case';
import { UpdateQuestionStatusUseCase } from '../application/use-cases/update-question-status.use-case';
import { UpdateQuestionUseCase } from '../application/use-cases/update-question.use-case';
import { IAdminQuestionRepository } from '../domain/ports/admin-question.repository.port';
import { IAdminReportRepository } from '../domain/ports/admin-report.repository.port';
import { IAdminUnitOfWork } from '../domain/ports/admin-unit-of-work.port';
import { AdminQuestionsController } from '../presentation/controllers/admin-questions.controller';
import { AdminReportsController } from '../presentation/controllers/admin-reports.controller';
import {
  ADMIN_QUESTION_REPOSITORY,
  ADMIN_REPORT_REPOSITORY,
  ADMIN_UNIT_OF_WORK,
} from './admin.tokens';
import { PrismaAdminQuestionRepository } from './prisma/prisma-admin-question.repository';
import { PrismaAdminReportRepository } from './prisma/prisma-admin-report.repository';
import { PrismaAdminUnitOfWork } from './prisma/prisma-admin-unit-of-work';

@Module({
  controllers: [AdminQuestionsController, AdminReportsController],
  providers: [
    {
      provide: ADMIN_QUESTION_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaAdminQuestionRepository(prisma),
    },
    {
      provide: ADMIN_REPORT_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaAdminReportRepository(prisma),
    },
    {
      provide: ADMIN_UNIT_OF_WORK,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaAdminUnitOfWork(prisma),
    },
    {
      provide: ListQuestionsUseCase,
      inject: [ADMIN_QUESTION_REPOSITORY],
      useFactory: (questionRepository: IAdminQuestionRepository) =>
        new ListQuestionsUseCase(questionRepository),
    },
    {
      provide: CreateQuestionUseCase,
      inject: [ADMIN_QUESTION_REPOSITORY, ID_GENERATOR],
      useFactory: (questionRepository: IAdminQuestionRepository, idGenerator: IIdGenerator) =>
        new CreateQuestionUseCase(questionRepository, idGenerator),
    },
    {
      provide: UpdateQuestionUseCase,
      inject: [ADMIN_QUESTION_REPOSITORY],
      useFactory: (questionRepository: IAdminQuestionRepository) =>
        new UpdateQuestionUseCase(questionRepository),
    },
    {
      provide: UpdateQuestionStatusUseCase,
      inject: [ADMIN_QUESTION_REPOSITORY],
      useFactory: (questionRepository: IAdminQuestionRepository) =>
        new UpdateQuestionStatusUseCase(questionRepository),
    },
    {
      provide: ListReportsUseCase,
      inject: [ADMIN_REPORT_REPOSITORY],
      useFactory: (reportRepository: IAdminReportRepository) =>
        new ListReportsUseCase(reportRepository),
    },
    {
      provide: GetReportDetailUseCase,
      inject: [ADMIN_REPORT_REPOSITORY],
      useFactory: (reportRepository: IAdminReportRepository) =>
        new GetReportDetailUseCase(reportRepository),
    },
    {
      provide: ResolveReportUseCase,
      inject: [ADMIN_UNIT_OF_WORK, DOMAIN_EVENT_BUS, CLOCK_PORT, ID_GENERATOR],
      useFactory: (
        unitOfWork: IAdminUnitOfWork,
        eventBus: IDomainEventBus,
        clock: IClock,
        idGenerator: IIdGenerator,
      ) => new ResolveReportUseCase(unitOfWork, eventBus, clock, idGenerator),
    },
  ],
  exports: [ADMIN_QUESTION_REPOSITORY, ADMIN_REPORT_REPOSITORY],
})
export class AdminModule {}
