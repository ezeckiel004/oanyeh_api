import { IClock } from '../../src/shared/domain/ports/clock.port';
import { IDomainEventBus } from '../../src/shared/domain/ports/domain-event-bus.port';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { AccountStatusChangedEvent } from '../../src/shared/events/account.events';
import { AdminMapper } from '../../src/modules/admin/application/mappers/admin.mapper';
import { CreateQuestionUseCase } from '../../src/modules/admin/application/use-cases/create-question.use-case';
import { GetReportDetailUseCase } from '../../src/modules/admin/application/use-cases/get-report-detail.use-case';
import { ListQuestionsUseCase } from '../../src/modules/admin/application/use-cases/list-questions.use-case';
import { ListReportsUseCase } from '../../src/modules/admin/application/use-cases/list-reports.use-case';
import { ResolveReportUseCase } from '../../src/modules/admin/application/use-cases/resolve-report.use-case';
import { UpdateQuestionStatusUseCase } from '../../src/modules/admin/application/use-cases/update-question-status.use-case';
import { UpdateQuestionUseCase } from '../../src/modules/admin/application/use-cases/update-question.use-case';
import { AdminQuestionRecord } from '../../src/modules/admin/domain/entities/admin.types';
import {
  InvalidQuestionVariantError,
  QuestionCodeAlreadyExistsError,
  QuestionNotFoundError,
  ReportAlreadyFinalizedError,
  ReportNotFoundError,
  TargetUserNotFoundError,
} from '../../src/modules/admin/domain/errors/admin.errors';
import { IAdminQuestionRepository } from '../../src/modules/admin/domain/ports/admin-question.repository.port';
import { IAdminReportRepository } from '../../src/modules/admin/domain/ports/admin-report.repository.port';
import { IAdminUnitOfWork } from '../../src/modules/admin/domain/ports/admin-unit-of-work.port';

describe('Admin Application Use Cases & Mapper', () => {
  const now = new Date('2026-11-29T10:00:00.000Z');

  const sampleQuestion: AdminQuestionRecord = {
    id: 'q-11111111-1111-4111-8111-111111111111',
    code: 'T1_VALUES_01',
    tierNumber: 1,
    category: 'VALUES',
    questionType: 'SINGLE_CHOICE',
    status: 'DRAFT',
    createdAt: now,
    updatedAt: now,
    withFaith: {
      id: 'v-1',
      questionId: 'q-11111111-1111-4111-8111-111111111111',
      faithMode: 'WITH_FAITH',
      promptText: 'Question avec foi valide',
      helperText: null,
      options: [
        { id: 'o-2', variantId: 'v-1', optionKey: 'B', label: 'Option B', orderIndex: 2 },
        { id: 'o-1', variantId: 'v-1', optionKey: 'A', label: 'Option A', orderIndex: 1 },
      ],
    },
    withoutFaith: {
      id: 'v-2',
      questionId: 'q-11111111-1111-4111-8111-111111111111',
      faithMode: 'WITHOUT_FAITH',
      promptText: 'Question sans foi valide',
      helperText: 'Aide',
      options: [
        { id: 'o-3', variantId: 'v-2', optionKey: 'A', label: 'Option A', orderIndex: 1 },
        { id: 'o-4', variantId: 'v-2', optionKey: 'B', label: 'Option B', orderIndex: 2 },
      ],
    },
  };

  function makeQuestionRepoMock(): jest.Mocked<IAdminQuestionRepository> {
    return {
      list: jest.fn(),
      findById: jest.fn(),
      findByCode: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateStatus: jest.fn(),
    };
  }

  function makeReportRepoMock(): jest.Mocked<IAdminReportRepository> {
    return {
      list: jest.fn(),
      findById: jest.fn(),
      findDetailById: jest.fn(),
      findUserStatus: jest.fn(),
      updateReportResolution: jest.fn(),
      createModerationLog: jest.fn(),
      applyAccountSanction: jest.fn(),
    };
  }

  it('AdminMapper handles missing variant gracefully and sorts options', () => {
    const view = AdminMapper.toQuestionView({
      ...sampleQuestion,
      withoutFaith: null,
    });
    expect(view.withFaith.options.map((o) => o.optionKey)).toEqual(['A', 'B']);
    expect(view.withoutFaith).toEqual({ promptText: '', helperText: null, options: [] });
  });

  it('ListQuestionsUseCase validates tierNumber and returns paginated results', async () => {
    const repo = makeQuestionRepoMock();
    repo.list.mockResolvedValue({ items: [sampleQuestion], total: 1 });
    const useCase = new ListQuestionsUseCase(repo);

    const res = await useCase.execute({ page: 1, limit: 10, tierNumber: 1, status: 'DRAFT' });
    expect(res.items).toHaveLength(1);
    expect(res.pagination).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });

    await expect(useCase.execute({ tierNumber: 31 })).rejects.toThrow(InvalidQuestionVariantError);
  });

  it('CreateQuestionUseCase creates question and rejects duplicate codes', async () => {
    const repo = makeQuestionRepoMock();
    const idGen: IIdGenerator = { nextUuid: () => '  Q-UUID-1  ' };
    const useCase = new CreateQuestionUseCase(repo, idGen);

    repo.findByCode.mockResolvedValueOnce(sampleQuestion);
    await expect(
      useCase.execute({
        code: 'T1_VALUES_01',
        tierNumber: 1,
        category: 'VALUES',
        questionType: 'OPEN_TEXT',
        withFaith: { promptText: 'Question avec foi', options: [] },
        withoutFaith: { promptText: 'Question sans foi', options: [] },
      }),
    ).rejects.toThrow(QuestionCodeAlreadyExistsError);

    repo.findByCode.mockResolvedValueOnce(null);
    repo.create.mockResolvedValueOnce(sampleQuestion);

    const created = await useCase.execute({
      code: '  T1_VALUES_01 ',
      tierNumber: 1,
      category: 'VALUES',
      questionType: 'SINGLE_CHOICE',
      withFaith: {
        promptText: 'Question avec foi valide',
        options: [
          { optionKey: 'A', label: 'Option A', orderIndex: 1 },
          { optionKey: 'B', label: 'Option B', orderIndex: 2 },
        ],
      },
      withoutFaith: {
        promptText: 'Question sans foi valide',
        options: [
          { optionKey: 'A', label: 'Option A', orderIndex: 1 },
          { optionKey: 'B', label: 'Option B', orderIndex: 2 },
        ],
      },
    });
    expect(created.code).toBe('T1_VALUES_01');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'q-uuid-1', code: 'T1_VALUES_01' }),
    );
  });

  it('UpdateQuestionUseCase merges existing variants and throws QuestionNotFoundError when missing', async () => {
    const repo = makeQuestionRepoMock();
    const useCase = new UpdateQuestionUseCase(repo);

    repo.findById.mockResolvedValueOnce(null);
    await expect(useCase.execute({ questionId: 'MISSING', tierNumber: 2 })).rejects.toThrow(
      QuestionNotFoundError,
    );

    repo.findById.mockResolvedValueOnce(sampleQuestion);
    repo.update.mockResolvedValueOnce({ ...sampleQuestion, tierNumber: 2 });
    const updatedScalar = await useCase.execute({
      questionId: '  Q-11111111-1111-4111-8111-111111111111 ',
      tierNumber: 2,
    });
    expect(updatedScalar.tierNumber).toBe(2);

    // Updating to OPEN_TEXT with existing options fails R3 consistency unless options are cleared
    repo.findById.mockResolvedValueOnce(sampleQuestion);
    await expect(
      useCase.execute({
        questionId: sampleQuestion.id,
        questionType: 'OPEN_TEXT',
      }),
    ).rejects.toThrow(InvalidQuestionVariantError);

    // Updating both variants when changing to OPEN_TEXT succeeds
    repo.findById.mockResolvedValueOnce(sampleQuestion);
    repo.update.mockResolvedValueOnce({ ...sampleQuestion, questionType: 'OPEN_TEXT' });
    const updatedType = await useCase.execute({
      questionId: sampleQuestion.id,
      questionType: 'OPEN_TEXT',
      withFaith: { promptText: 'Texte libre avec foi', options: [] },
      withoutFaith: { promptText: 'Texte libre sans foi', options: [] },
    });
    expect(updatedType.questionType).toBe('OPEN_TEXT');
  });

  it('UpdateQuestionStatusUseCase blocks publishing incomplete R3 questions', async () => {
    const repo = makeQuestionRepoMock();
    const useCase = new UpdateQuestionStatusUseCase(repo);

    repo.findById.mockResolvedValueOnce(null);
    await expect(useCase.execute({ questionId: 'missing', status: 'PUBLISHED' })).rejects.toThrow(
      QuestionNotFoundError,
    );

    repo.findById.mockResolvedValueOnce({ ...sampleQuestion, withoutFaith: null });
    await expect(
      useCase.execute({ questionId: sampleQuestion.id, status: 'PUBLISHED' }),
    ).rejects.toThrow(InvalidQuestionVariantError);

    repo.findById.mockResolvedValueOnce(sampleQuestion);
    repo.updateStatus.mockResolvedValueOnce({ ...sampleQuestion, status: 'PUBLISHED' });
    const published = await useCase.execute({
      questionId: sampleQuestion.id.toUpperCase(),
      status: 'PUBLISHED',
    });
    expect(published.status).toBe('PUBLISHED');
  });

  it('ListReportsUseCase and GetReportDetailUseCase handle normalization and missing report', async () => {
    const repo = makeReportRepoMock();
    const listUseCase = new ListReportsUseCase(repo);
    const detailUseCase = new GetReportDetailUseCase(repo);

    repo.list.mockResolvedValueOnce({
      items: [
        {
          id: 'r-1',
          reporterId: 'u-1',
          reportedUserId: 'u-2',
          contextType: 'PROFILE',
          contextId: null,
          reason: 'HARASSMENT',
          details: null,
          status: 'OPEN',
          moderationAction: null,
          moderatorNote: null,
          reviewedById: null,
          createdAt: now,
          resolvedAt: null,
        },
      ],
      total: 1,
    });
    const listRes = await listUseCase.execute({ page: 1, limit: 20, status: 'OPEN' });
    expect(listRes.items[0].reportId).toBe('r-1');

    repo.findDetailById.mockResolvedValueOnce(null);
    await expect(detailUseCase.execute({ reportId: 'R-MISSING' })).rejects.toThrow(
      ReportNotFoundError,
    );

    repo.findDetailById.mockResolvedValueOnce({
      id: 'r-1',
      reporterId: 'u-1',
      reportedUserId: 'u-2',
      contextType: 'CHAT_MESSAGE',
      contextId: 'm-1',
      reportedSnippet: 'Message signalé uniquement',
      reason: 'HARASSMENT',
      details: 'Détails',
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });
    const detail = await detailUseCase.execute({ reportId: ' R-1 ' });
    expect(detail.reportedSnippet).toBe('Message signalé uniquement');
    expect(repo.findDetailById).toHaveBeenLastCalledWith('r-1');
  });

  it('ResolveReportUseCase creates ModerationLog, applies sanction, and emits AccountStatusChangedEvent', async () => {
    const repo = makeReportRepoMock();
    const unitOfWork: IAdminUnitOfWork = {
      runInTransaction: async (work) => work({ reports: repo }),
    };
    const eventBus: jest.Mocked<IDomainEventBus> = {
      publish: jest.fn().mockResolvedValue(undefined),
      publishAll: jest.fn().mockResolvedValue(undefined),
    };
    const clock: IClock = {
      now: () => now,
      todayUtcDateString: () => '2026-11-29',
    };
    const idGenerator: IIdGenerator = {
      nextUuid: () => 'LOG-1111',
    };

    const useCase = new ResolveReportUseCase(unitOfWork, eventBus, clock, idGenerator);

    // Report missing
    repo.findById.mockResolvedValueOnce(null);
    await expect(
      useCase.execute({
        reportId: 'r-missing',
        actorId: 'mod-1',
        status: 'RESOLVED',
        moderationAction: 'NONE',
      }),
    ).rejects.toThrow(ReportNotFoundError);

    // Target user missing
    repo.findById.mockResolvedValueOnce({
      id: 'r-1',
      reporterId: 'u-1',
      reportedUserId: 'u-2',
      contextType: 'PROFILE',
      contextId: null,
      reason: 'SPAM_SCAM',
      details: null,
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });
    repo.findUserStatus.mockResolvedValueOnce(null);
    await expect(
      useCase.execute({
        reportId: 'r-1',
        actorId: 'mod-1',
        status: 'RESOLVED',
        moderationAction: 'WARNING',
      }),
    ).rejects.toThrow(TargetUserNotFoundError);

    // Valid WARNING -> no AccountStatusChangedEvent emitted
    repo.findById.mockResolvedValueOnce({
      id: 'r-1',
      reporterId: 'u-1',
      reportedUserId: 'u-2',
      contextType: 'PROFILE',
      contextId: null,
      reason: 'SPAM_SCAM',
      details: null,
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });
    repo.findUserStatus.mockResolvedValueOnce('ACTIVE');
    repo.updateReportResolution.mockResolvedValueOnce(true);
    repo.findDetailById.mockResolvedValueOnce({
      id: 'r-1',
      reporterId: 'u-1',
      reportedUserId: 'u-2',
      contextType: 'PROFILE',
      contextId: null,
      reportedSnippet: 'Bio suspecte',
      reason: 'SPAM_SCAM',
      details: null,
      status: 'RESOLVED',
      moderationAction: 'WARNING',
      moderatorNote: 'Avertissement envoyé',
      reviewedById: 'mod-1',
      createdAt: now,
      resolvedAt: now,
    });

    const warnRes = await useCase.execute({
      reportId: 'R-1',
      actorId: 'MOD-1',
      status: 'RESOLVED',
      moderationAction: 'WARNING',
      moderatorNote: 'Avertissement envoyé',
    });
    expect(warnRes.moderationAction).toBe('WARNING');
    expect(repo.createModerationLog).toHaveBeenCalledWith({
      id: 'log-1111',
      reportId: 'r-1',
      actorId: 'mod-1',
      targetUserId: 'u-2',
      action: 'WARNING',
      reasonCode: 'SPAM_SCAM',
      createdAt: now,
    });
    expect(repo.applyAccountSanction).not.toHaveBeenCalled();
    expect(eventBus.publish).not.toHaveBeenCalled();

    // Valid BAN_USER -> sanction + AccountStatusChangedEvent
    repo.findById.mockResolvedValueOnce({
      id: 'r-2',
      reporterId: 'u-1',
      reportedUserId: 'u-2',
      contextType: 'CHAT_MESSAGE',
      contextId: 'msg-1',
      reason: 'HATE_SPEECH',
      details: null,
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });
    repo.findUserStatus.mockResolvedValueOnce('ACTIVE');
    repo.updateReportResolution.mockResolvedValueOnce(true);
    repo.findDetailById.mockResolvedValueOnce({
      id: 'r-2',
      reporterId: 'u-1',
      reportedUserId: 'u-2',
      contextType: 'CHAT_MESSAGE',
      contextId: 'msg-1',
      reportedSnippet: 'Message haineux',
      reason: 'HATE_SPEECH',
      details: null,
      status: 'RESOLVED',
      moderationAction: 'BAN_USER',
      moderatorNote: 'Bannissement définitif',
      reviewedById: 'admin-1',
      createdAt: now,
      resolvedAt: now,
    });

    await useCase.execute({
      reportId: 'r-2',
      actorId: 'admin-1',
      status: 'RESOLVED',
      moderationAction: 'BAN_USER',
      moderatorNote: 'Bannissement définitif',
    });
    expect(repo.applyAccountSanction).toHaveBeenCalledWith({
      targetUserId: 'u-2',
      actorId: 'admin-1',
      status: 'BANNED',
      suspendedUntil: null,
      now,
      closeActiveRelations: true,
    });
    expect(eventBus.publish).toHaveBeenCalledWith(expect.any(AccountStatusChangedEvent));

    // Concurrent resolution conflict -> updateReportResolution returns false -> 409 CONFLICT
    repo.findById.mockResolvedValueOnce({
      id: 'r-3',
      reporterId: 'u-1',
      reportedUserId: 'u-2',
      contextType: 'PROFILE',
      contextId: null,
      reason: 'SPAM_SCAM',
      details: null,
      status: 'OPEN',
      moderationAction: null,
      moderatorNote: null,
      reviewedById: null,
      createdAt: now,
      resolvedAt: null,
    });
    repo.findUserStatus.mockResolvedValueOnce('ACTIVE');
    repo.updateReportResolution.mockResolvedValueOnce(false);

    await expect(
      useCase.execute({
        reportId: 'r-3',
        actorId: 'admin-1',
        status: 'RESOLVED',
        moderationAction: 'BAN_USER',
      }),
    ).rejects.toThrow(ReportAlreadyFinalizedError);
    expect(repo.createModerationLog).toHaveBeenCalledTimes(2);
  });
});
