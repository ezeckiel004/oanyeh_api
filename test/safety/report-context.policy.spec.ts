import {
  InvalidReportContextError,
  JourneyAnswerNotRevealedForReportError,
  MissingReportContextIdError,
  ReportContextForbiddenError,
  ReportTargetNotFoundError,
  SelfReportNotAllowedError,
} from '../../src/modules/safety/domain/errors/safety.errors';
import { ReportContextPolicy } from '../../src/modules/safety/domain/policies/report-context.policy';

describe('ReportContextPolicy (Unit)', () => {
  const reporterId = '11111111-1111-4111-8111-111111111111';
  const reportedUserId = '22222222-2222-4222-8222-222222222222';
  const outsiderId = '33333333-3333-4333-8333-333333333333';
  const contextId = '44444444-4444-4444-8444-444444444444';

  it('rejects self-reporting with SelfReportNotAllowedError', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId: reporterId,
        contextType: 'PROFILE',
        contextId: null,
        targetContext: null,
      }),
    ).toThrow(SelfReportNotAllowedError);
  });

  it('allows PROFILE report when contextId is null or matches reportedUserId', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'PROFILE',
        contextId: null,
        targetContext: null,
      }),
    ).not.toThrow();

    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'PROFILE',
        contextId: reportedUserId,
        targetContext: null,
      }),
    ).not.toThrow();
  });

  it('rejects PROFILE report when contextId does not match reportedUserId', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'PROFILE',
        contextId: outsiderId,
        targetContext: null,
      }),
    ).toThrow(InvalidReportContextError);
  });

  it('requires contextId for CHAT_MESSAGE and JOURNEY_ANSWER reports', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'CHAT_MESSAGE',
        contextId: null,
        targetContext: null,
      }),
    ).toThrow(MissingReportContextIdError);

    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'JOURNEY_ANSWER',
        contextId: null,
        targetContext: null,
      }),
    ).toThrow(MissingReportContextIdError);
  });

  it('rejects CHAT_MESSAGE report if message is missing, outside conversation, or wrong sender', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'CHAT_MESSAGE',
        contextId,
        targetContext: null,
      }),
    ).toThrow(ReportTargetNotFoundError);

    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId: outsiderId,
        reportedUserId,
        contextType: 'CHAT_MESSAGE',
        contextId,
        targetContext: {
          kind: 'CHAT_MESSAGE',
          messageId: contextId,
          senderId: reportedUserId,
          participantAId: reporterId,
          participantBId: reportedUserId,
        },
      }),
    ).toThrow(ReportContextForbiddenError);

    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'CHAT_MESSAGE',
        contextId,
        targetContext: {
          kind: 'CHAT_MESSAGE',
          messageId: contextId,
          senderId: reporterId,
          participantAId: reporterId,
          participantBId: reportedUserId,
        },
      }),
    ).toThrow(InvalidReportContextError);
  });

  it('allows CHAT_MESSAGE report when reporter is participant and sender matches reportedUserId', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'CHAT_MESSAGE',
        contextId,
        targetContext: {
          kind: 'CHAT_MESSAGE',
          messageId: contextId,
          senderId: reportedUserId,
          participantAId: reporterId,
          participantBId: reportedUserId,
        },
      }),
    ).not.toThrow();
  });

  it('rejects JOURNEY_ANSWER report with 403 TIER_NOT_REVEALED when tier is LOCKED or IN_PROGRESS (R1)', () => {
    for (const tierStatus of ['LOCKED', 'IN_PROGRESS'] as const) {
      expect(() =>
        ReportContextPolicy.assertCanReport({
          reporterId,
          reportedUserId,
          contextType: 'JOURNEY_ANSWER',
          contextId,
          targetContext: {
            kind: 'JOURNEY_ANSWER',
            answerId: contextId,
            authorUserId: reportedUserId,
            tierStatus,
            participantAId: reporterId,
            participantBId: reportedUserId,
          },
        }),
      ).toThrow(JourneyAnswerNotRevealedForReportError);
    }

    // Even if authorUserId does not match reportedUserId, R1 blocks before leaking ownership.
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'JOURNEY_ANSWER',
        contextId,
        targetContext: {
          kind: 'JOURNEY_ANSWER',
          answerId: contextId,
          authorUserId: reporterId,
          tierStatus: 'IN_PROGRESS',
          participantAId: reporterId,
          participantBId: reportedUserId,
        },
      }),
    ).toThrow(JourneyAnswerNotRevealedForReportError);
  });

  it('rejects JOURNEY_ANSWER report when answer is missing or wrong target kind', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'JOURNEY_ANSWER',
        contextId,
        targetContext: null,
      }),
    ).toThrow(ReportTargetNotFoundError);

    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'JOURNEY_ANSWER',
        contextId,
        targetContext: {
          kind: 'CHAT_MESSAGE',
          messageId: contextId,
          senderId: reportedUserId,
          participantAId: reporterId,
          participantBId: reportedUserId,
        },
      }),
    ).toThrow(ReportTargetNotFoundError);
  });

  it('rejects JOURNEY_ANSWER report when reporter is not a journey participant', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId: outsiderId,
        reportedUserId,
        contextType: 'JOURNEY_ANSWER',
        contextId,
        targetContext: {
          kind: 'JOURNEY_ANSWER',
          answerId: contextId,
          authorUserId: reportedUserId,
          tierStatus: 'COMPLETED',
          participantAId: reporterId,
          participantBId: reportedUserId,
        },
      }),
    ).toThrow(ReportContextForbiddenError);
  });

  it('rejects JOURNEY_ANSWER report when tier is COMPLETED but answer belongs to another user', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId,
        reportedUserId,
        contextType: 'JOURNEY_ANSWER',
        contextId,
        targetContext: {
          kind: 'JOURNEY_ANSWER',
          answerId: contextId,
          authorUserId: reporterId,
          tierStatus: 'COMPLETED',
          participantAId: reporterId,
          participantBId: reportedUserId,
        },
      }),
    ).toThrow(InvalidReportContextError);
  });

  it('allows JOURNEY_ANSWER report when tier is COMPLETED and author matches reportedUserId (participant B)', () => {
    expect(() =>
      ReportContextPolicy.assertCanReport({
        reporterId: reportedUserId,
        reportedUserId: reporterId,
        contextType: 'JOURNEY_ANSWER',
        contextId,
        targetContext: {
          kind: 'JOURNEY_ANSWER',
          answerId: contextId,
          authorUserId: reporterId,
          tierStatus: 'COMPLETED',
          participantAId: reporterId,
          participantBId: reportedUserId,
        },
      }),
    ).not.toThrow();
  });

  it('constructs default safety domain errors cleanly', () => {
    expect(new MissingReportContextIdError().statusCode).toBe(400);
    expect(new InvalidReportContextError().statusCode).toBe(400);
    expect(new ReportTargetNotFoundError().statusCode).toBe(404);
    expect(new ReportContextForbiddenError().statusCode).toBe(403);
  });
});
