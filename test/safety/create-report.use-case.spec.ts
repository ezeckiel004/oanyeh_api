import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { AccountBlockedEvent } from '../../src/shared/events/account.events';
import { CreateReportUseCase } from '../../src/modules/safety/application/use-cases/create-report.use-case';
import {
  AccountDeletedOrUnavailableError,
  AccountSuspendedForSafetyError,
  ReportedUserNotFoundError,
  SelfReportNotAllowedError,
} from '../../src/modules/safety/domain/errors/safety.errors';
import { ISafetyReportRepository } from '../../src/modules/safety/domain/ports/safety-report.repository.port';
import { ISafetyUnitOfWork } from '../../src/modules/safety/domain/ports/safety-unit-of-work.port';
import { ISafetyAccountRepository } from '../../src/modules/safety/domain/ports/safety-account.repository.port';

describe('CreateReportUseCase (Unit)', () => {
  const reporterId = '11111111-1111-4111-8111-111111111111';
  const reportedUserId = '22222222-2222-4222-8222-222222222222';
  const reportId = '33333333-3333-4333-8333-333333333333';
  const now = new Date('2026-11-28T12:00:00.000Z');

  let reportRepository: jest.Mocked<ISafetyReportRepository>;
  let unitOfWork: ISafetyUnitOfWork;
  let eventBus: jest.Mocked<IDomainEventBus>;
  let clock: IClock;
  let idGenerator: IIdGenerator;
  let useCase: CreateReportUseCase;

  beforeEach(() => {
    reportRepository = {
      findUserStatus: jest.fn(),
      findTargetContext: jest.fn(),
      createReport: jest.fn(),
      ensureBlockAndCloseRelations: jest.fn(),
    };
    unitOfWork = {
      runInTransaction: jest.fn(async (work) =>
        work({
          reports: reportRepository,
          accounts: {} as ISafetyAccountRepository,
        }),
      ),
    };
    eventBus = {
      publish: jest.fn().mockResolvedValue(undefined),
      publishAll: jest.fn().mockResolvedValue(undefined),
    };
    clock = {
      now: () => now,
      todayUtcDateString: () => '2026-11-28',
    };
    idGenerator = {
      nextUuid: () => reportId,
    };

    useCase = new CreateReportUseCase(reportRepository, unitOfWork, eventBus, clock, idGenerator);
  });

  it('throws AccountDeletedOrUnavailableError when reporter does not exist', async () => {
    reportRepository.findUserStatus.mockResolvedValueOnce(null);

    await expect(
      useCase.execute({
        reporterId,
        reportedUserId,
        contextType: 'PROFILE',
        contextId: null,
        reason: 'HARASSMENT',
        details: null,
        alsoBlock: true,
      }),
    ).rejects.toThrow(AccountDeletedOrUnavailableError);
  });

  it.each(['DELETED', 'SUSPENDED', 'BANNED'] as const)(
    'throws AccountSuspendedForSafetyError when reporter status is %s',
    async (status) => {
      reportRepository.findUserStatus.mockResolvedValueOnce(status);

      await expect(
        useCase.execute({
          reporterId,
          reportedUserId,
          contextType: 'PROFILE',
          contextId: null,
          reason: 'HARASSMENT',
          details: null,
          alsoBlock: true,
        }),
      ).rejects.toThrow(AccountSuspendedForSafetyError);
    },
  );

  it('throws SelfReportNotAllowedError when reporting oneself', async () => {
    reportRepository.findUserStatus.mockResolvedValueOnce('ACTIVE');

    await expect(
      useCase.execute({
        reporterId,
        reportedUserId: reporterId,
        contextType: 'PROFILE',
        contextId: null,
        reason: 'OTHER',
        details: null,
        alsoBlock: false,
      }),
    ).rejects.toThrow(SelfReportNotAllowedError);
  });

  it('throws ReportedUserNotFoundError when reportedUser does not exist', async () => {
    reportRepository.findUserStatus.mockResolvedValueOnce('ACTIVE').mockResolvedValueOnce(null);

    await expect(
      useCase.execute({
        reporterId,
        reportedUserId,
        contextType: 'PROFILE',
        contextId: null,
        reason: 'SPAM_SCAM',
        details: null,
        alsoBlock: true,
      }),
    ).rejects.toThrow(ReportedUserNotFoundError);
  });

  it('creates a PROFILE report without querying targetContext and publishes AccountBlockedEvent when alsoBlock is true', async () => {
    reportRepository.findUserStatus.mockResolvedValue('ACTIVE');
    reportRepository.createReport.mockResolvedValue({
      id: reportId,
      reporterId,
      reportedUserId,
      contextType: 'PROFILE',
      contextId: null,
      reason: 'HARASSMENT',
      details: 'Comportement inapproprié',
      status: 'OPEN',
      createdAt: now,
    });
    reportRepository.ensureBlockAndCloseRelations.mockResolvedValue({
      affectedMatchIds: ['m1'],
      affectedJourneyIds: ['j1'],
      affectedConversationIds: ['c1'],
    });

    const result = await useCase.execute({
      reporterId,
      reportedUserId,
      contextType: 'PROFILE',
      contextId: null,
      reason: 'HARASSMENT',
      details: 'Comportement inapproprié',
      alsoBlock: true,
    });

    expect(reportRepository.findTargetContext).not.toHaveBeenCalled();
    expect(reportRepository.ensureBlockAndCloseRelations).toHaveBeenCalledWith(
      reporterId,
      reportedUserId,
      now,
    );
    expect(eventBus.publish).toHaveBeenCalledTimes(1);
    const publishedEvent = eventBus.publish.mock.calls[0][0] as AccountBlockedEvent;
    expect(publishedEvent.payload).toEqual({
      blockerUserId: reporterId,
      blockedUserId: reportedUserId,
      affectedMatchIds: ['m1'],
      affectedJourneyIds: ['j1'],
      affectedConversationIds: ['c1'],
    });
    expect(result).toEqual({
      reportId,
      status: 'OPEN',
      blocked: true,
      createdAt: now.toISOString(),
    });
  });

  it('creates a CHAT_MESSAGE report with alsoBlock=false without blocking or emitting event', async () => {
    const messageId = '44444444-4444-4444-8444-444444444444';
    reportRepository.findUserStatus.mockResolvedValue('ACTIVE');
    reportRepository.findTargetContext.mockResolvedValue({
      kind: 'CHAT_MESSAGE',
      messageId,
      senderId: reportedUserId,
      participantAId: reporterId,
      participantBId: reportedUserId,
    });
    reportRepository.createReport.mockResolvedValue({
      id: reportId,
      reporterId,
      reportedUserId,
      contextType: 'CHAT_MESSAGE',
      contextId: messageId,
      reason: 'HATE_SPEECH',
      details: null,
      status: 'OPEN',
      createdAt: now,
    });

    const result = await useCase.execute({
      reporterId,
      reportedUserId,
      contextType: 'CHAT_MESSAGE',
      contextId: messageId,
      reason: 'HATE_SPEECH',
      details: null,
      alsoBlock: false,
    });

    expect(reportRepository.findTargetContext).toHaveBeenCalledWith('CHAT_MESSAGE', messageId);
    expect(reportRepository.ensureBlockAndCloseRelations).not.toHaveBeenCalled();
    expect(eventBus.publish).not.toHaveBeenCalled();
    expect(result.blocked).toBe(false);
  });
});
