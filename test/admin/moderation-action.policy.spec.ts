import {
  CannotDowngradeBannedAccountError,
  CannotModerateDeletedAccountError,
  InvalidModerationActionError,
  ReportAlreadyFinalizedError,
} from '../../src/modules/admin/domain/errors/admin.errors';
import { ModerationActionPolicy } from '../../src/modules/admin/domain/policies/moderation-action.policy';

describe('ModerationActionPolicy', () => {
  const now = new Date('2026-11-29T12:00:00.000Z');

  it('rejects transitioning already RESOLVED or DISMISSED reports', () => {
    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'RESOLVED',
        targetUserId: 'u-1',
        targetUserStatus: 'ACTIVE',
        requestedStatus: 'DISMISSED',
        moderationAction: 'NONE',
        now,
      }),
    ).toThrow(ReportAlreadyFinalizedError);

    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'DISMISSED',
        targetUserId: 'u-1',
        targetUserStatus: 'ACTIVE',
        requestedStatus: 'RESOLVED',
        moderationAction: 'WARNING',
        now,
      }),
    ).toThrow(ReportAlreadyFinalizedError);
  });

  it('enforces NONE action for IN_REVIEW and DISMISSED', () => {
    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'ACTIVE',
        requestedStatus: 'IN_REVIEW',
        moderationAction: 'WARNING',
        now,
      }),
    ).toThrow(InvalidModerationActionError);

    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'ACTIVE',
        requestedStatus: 'DISMISSED',
        moderationAction: 'BAN_USER',
        now,
      }),
    ).toThrow(InvalidModerationActionError);

    const inReview = ModerationActionPolicy.evaluate({
      reportId: 'r-1',
      currentReportStatus: 'OPEN',
      targetUserId: 'u-1',
      targetUserStatus: 'ACTIVE',
      requestedStatus: 'IN_REVIEW',
      moderationAction: 'NONE',
      moderatorNote: '  En attente de vérification  ',
      now,
    });
    expect(inReview).toEqual({
      reportStatus: 'IN_REVIEW',
      moderationAction: 'NONE',
      moderatorNote: 'En attente de vérification',
      resolvedAt: null,
      newAccountStatus: null,
      suspendedUntil: null,
      revokeRefreshTokens: false,
      closeActiveRelations: false,
    });
  });

  it('computes suspendedUntil and revokes tokens on SUSPEND_USER', () => {
    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'ACTIVE',
        requestedStatus: 'RESOLVED',
        moderationAction: 'SUSPEND_USER',
        suspensionDays: null,
        now,
      }),
    ).toThrow(InvalidModerationActionError);

    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'ACTIVE',
        requestedStatus: 'RESOLVED',
        moderationAction: 'SUSPEND_USER',
        suspensionDays: 400,
        now,
      }),
    ).toThrow(InvalidModerationActionError);

    const decision = ModerationActionPolicy.evaluate({
      reportId: 'r-1',
      currentReportStatus: 'IN_REVIEW',
      targetUserId: 'u-1',
      targetUserStatus: 'ACTIVE',
      requestedStatus: 'RESOLVED',
      moderationAction: 'SUSPEND_USER',
      suspensionDays: 7,
      moderatorNote: '   ',
      now,
    });

    expect(decision).toEqual({
      reportStatus: 'RESOLVED',
      moderationAction: 'SUSPEND_USER',
      moderatorNote: null,
      resolvedAt: now,
      newAccountStatus: 'SUSPENDED',
      suspendedUntil: new Date('2026-12-06T12:00:00.000Z'),
      revokeRefreshTokens: true,
      closeActiveRelations: false,
    });
  });

  it('rejects suspensionDays when action is not SUSPEND_USER', () => {
    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'ACTIVE',
        requestedStatus: 'RESOLVED',
        moderationAction: 'WARNING',
        suspensionDays: 5,
        now,
      }),
    ).toThrow(InvalidModerationActionError);
  });

  it('rejects moderatorNote exceeding 1000 characters', () => {
    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'ACTIVE',
        requestedStatus: 'RESOLVED',
        moderationAction: 'WARNING',
        moderatorNote: 'a'.repeat(1001),
        now,
      }),
    ).toThrow(InvalidModerationActionError);
  });

  it('revokes tokens and closes active relations on BAN_USER, and blocks sanctions on DELETED accounts', () => {
    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'DELETED',
        requestedStatus: 'RESOLVED',
        moderationAction: 'BAN_USER',
        now,
      }),
    ).toThrow(CannotModerateDeletedAccountError);

    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'DELETED',
        requestedStatus: 'RESOLVED',
        moderationAction: 'SUSPEND_USER',
        suspensionDays: 3,
        now,
      }),
    ).toThrow(CannotModerateDeletedAccountError);

    expect(() =>
      ModerationActionPolicy.evaluate({
        reportId: 'r-1',
        currentReportStatus: 'OPEN',
        targetUserId: 'u-1',
        targetUserStatus: 'BANNED',
        requestedStatus: 'RESOLVED',
        moderationAction: 'SUSPEND_USER',
        suspensionDays: 7,
        now,
      }),
    ).toThrow(CannotDowngradeBannedAccountError);

    const banDecision = ModerationActionPolicy.evaluate({
      reportId: 'r-1',
      currentReportStatus: 'OPEN',
      targetUserId: 'u-1',
      targetUserStatus: 'ACTIVE',
      requestedStatus: 'RESOLVED',
      moderationAction: 'BAN_USER',
      moderatorNote: 'Harcèlement répété',
      now,
    });

    expect(banDecision).toEqual({
      reportStatus: 'RESOLVED',
      moderationAction: 'BAN_USER',
      moderatorNote: 'Harcèlement répété',
      resolvedAt: now,
      newAccountStatus: 'BANNED',
      suspendedUntil: null,
      revokeRefreshTokens: true,
      closeActiveRelations: true,
    });
  });
});
