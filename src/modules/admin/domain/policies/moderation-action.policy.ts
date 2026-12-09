import { AccountStatus, ModerationAction, ReportStatus } from '../entities/admin.types';
import {
  CannotDowngradeBannedAccountError,
  CannotModerateDeletedAccountError,
  InvalidModerationActionError,
  ReportAlreadyFinalizedError,
} from '../errors/admin.errors';

export type ResolvableReportStatus = Exclude<ReportStatus, 'OPEN'>;

export interface EvaluateModerationInput {
  reportId: string;
  currentReportStatus: ReportStatus;
  targetUserId: string;
  targetUserStatus: AccountStatus;
  requestedStatus: ResolvableReportStatus;
  moderationAction: ModerationAction;
  moderatorNote?: string | null;
  suspensionDays?: number | null;
  now: Date;
}

export interface ModerationDecision {
  reportStatus: ResolvableReportStatus;
  moderationAction: ModerationAction;
  moderatorNote: string | null;
  resolvedAt: Date | null;
  newAccountStatus: 'SUSPENDED' | 'BANNED' | null;
  suspendedUntil: Date | null;
  revokeRefreshTokens: boolean;
  closeActiveRelations: boolean;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Pure domain policy governing moderation transitions, sanction invariants,
 * suspension durations, and account-closure triggers.
 */
export class ModerationActionPolicy {
  static evaluate(input: EvaluateModerationInput): ModerationDecision {
    if (input.currentReportStatus === 'RESOLVED' || input.currentReportStatus === 'DISMISSED') {
      throw new ReportAlreadyFinalizedError(input.reportId, input.currentReportStatus);
    }

    if (input.requestedStatus === 'IN_REVIEW' && input.moderationAction !== 'NONE') {
      throw new InvalidModerationActionError(
        "Un signalement mis en cours d'examen (IN_REVIEW) doit avoir l'action NONE.",
        { requestedStatus: input.requestedStatus, moderationAction: input.moderationAction },
      );
    }

    if (input.requestedStatus === 'DISMISSED' && input.moderationAction !== 'NONE') {
      throw new InvalidModerationActionError(
        "Un signalement classé sans suite (DISMISSED) doit avoir l'action NONE.",
        { requestedStatus: input.requestedStatus, moderationAction: input.moderationAction },
      );
    }

    const moderatorNote = normalizeNote(input.moderatorNote);

    if (input.moderationAction === 'SUSPEND_USER') {
      if (
        input.suspensionDays === undefined ||
        input.suspensionDays === null ||
        !Number.isInteger(input.suspensionDays) ||
        input.suspensionDays < 1 ||
        input.suspensionDays > 365
      ) {
        throw new InvalidModerationActionError(
          'La durée de suspension (suspensionDays) doit être un entier compris entre 1 et 365 jours.',
          { field: 'suspensionDays', suspensionDays: input.suspensionDays ?? null },
        );
      }

      if (input.targetUserStatus === 'DELETED') {
        throw new CannotModerateDeletedAccountError(input.targetUserId);
      }

      if (input.targetUserStatus === 'BANNED') {
        throw new CannotDowngradeBannedAccountError(input.targetUserId);
      }

      const suspendedUntil = new Date(input.now.getTime() + input.suspensionDays * MS_PER_DAY);
      return {
        reportStatus: input.requestedStatus,
        moderationAction: input.moderationAction,
        moderatorNote,
        resolvedAt: input.now,
        newAccountStatus: 'SUSPENDED',
        suspendedUntil,
        revokeRefreshTokens: true,
        closeActiveRelations: false,
      };
    }

    if (input.suspensionDays !== undefined && input.suspensionDays !== null) {
      throw new InvalidModerationActionError(
        'suspensionDays ne peut être renseigné que pour une action SUSPEND_USER.',
        { field: 'suspensionDays', moderationAction: input.moderationAction },
      );
    }

    if (input.moderationAction === 'BAN_USER') {
      if (input.targetUserStatus === 'DELETED') {
        throw new CannotModerateDeletedAccountError(input.targetUserId);
      }

      if (input.targetUserStatus === 'BANNED') {
        throw new CannotDowngradeBannedAccountError(input.targetUserId);
      }

      return {
        reportStatus: input.requestedStatus,
        moderationAction: input.moderationAction,
        moderatorNote,
        resolvedAt: input.now,
        newAccountStatus: 'BANNED',
        suspendedUntil: null,
        revokeRefreshTokens: true,
        closeActiveRelations: true,
      };
    }

    return {
      reportStatus: input.requestedStatus,
      moderationAction: input.moderationAction,
      moderatorNote,
      resolvedAt: input.requestedStatus === 'IN_REVIEW' ? null : input.now,
      newAccountStatus: null,
      suspendedUntil: null,
      revokeRefreshTokens: false,
      closeActiveRelations: false,
    };
  }
}

function normalizeNote(note: string | null | undefined): string | null {
  if (note === undefined || note === null) {
    return null;
  }
  const trimmed = note.trim();
  if (trimmed.length > 1000) {
    throw new InvalidModerationActionError(
      'La note de modération ne peut pas dépasser 1000 caractères.',
      { field: 'moderatorNote' },
    );
  }
  return trimmed.length > 0 ? trimmed : null;
}
