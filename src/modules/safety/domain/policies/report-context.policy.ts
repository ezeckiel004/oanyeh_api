import { ReportContextType, ReportTargetContext } from '../entities/safety.types';
import {
  InvalidReportContextError,
  JourneyAnswerNotRevealedForReportError,
  MissingReportContextIdError,
  ReportContextForbiddenError,
  ReportTargetNotFoundError,
  SelfReportNotAllowedError,
} from '../errors/safety.errors';

export interface ValidateReportContextInput {
  reporterId: string;
  reportedUserId: string;
  contextType: ReportContextType;
  contextId: string | null;
  targetContext: ReportTargetContext | null;
}

/**
 * Pure domain policy enforcing report context integrity and R1 deferred-revelation secrecy.
 */
export class ReportContextPolicy {
  static assertCanReport(input: ValidateReportContextInput): void {
    const { reporterId, reportedUserId, contextType, contextId, targetContext } = input;

    if (reporterId === reportedUserId) {
      throw new SelfReportNotAllowedError();
    }

    if (contextType === 'PROFILE') {
      if (contextId !== null && contextId !== reportedUserId) {
        throw new InvalidReportContextError(
          "L'identifiant de contexte du profil ne correspond pas à l'utilisateur signalé.",
        );
      }
      return;
    }

    if (!contextId) {
      throw new MissingReportContextIdError(
        contextType === 'CHAT_MESSAGE'
          ? "L'identifiant du message signalé est requis."
          : "L'identifiant de la réponse signalée est requis.",
      );
    }

    if (contextType === 'CHAT_MESSAGE') {
      ReportContextPolicy.assertChatMessageContext(reporterId, reportedUserId, targetContext);
      return;
    }

    ReportContextPolicy.assertJourneyAnswerContext(reporterId, reportedUserId, targetContext);
  }

  private static assertChatMessageContext(
    reporterId: string,
    reportedUserId: string,
    targetContext: ReportTargetContext | null,
  ): void {
    if (!targetContext || targetContext.kind !== 'CHAT_MESSAGE') {
      throw new ReportTargetNotFoundError('Message signalé introuvable.');
    }

    if (!ReportContextPolicy.isParticipant(reporterId, targetContext)) {
      throw new ReportContextForbiddenError("Vous n'avez pas accès à cette conversation.");
    }

    if (targetContext.senderId !== reportedUserId) {
      throw new InvalidReportContextError(
        "Le message signalé n'appartient pas à l'utilisateur signalé.",
      );
    }
  }

  private static assertJourneyAnswerContext(
    reporterId: string,
    reportedUserId: string,
    targetContext: ReportTargetContext | null,
  ): void {
    if (!targetContext || targetContext.kind !== 'JOURNEY_ANSWER') {
      throw new ReportTargetNotFoundError('Réponse signalée introuvable.');
    }

    if (!ReportContextPolicy.isParticipant(reporterId, targetContext)) {
      throw new ReportContextForbiddenError("Vous n'avez pas accès à ce parcours.");
    }

    // R1: enforce tier completion before validating answer ownership so unrevealed answers never leak.
    if (targetContext.tierStatus !== 'COMPLETED') {
      throw new JourneyAnswerNotRevealedForReportError();
    }

    if (targetContext.authorUserId !== reportedUserId) {
      throw new InvalidReportContextError(
        "La réponse signalée n'appartient pas à l'utilisateur signalé.",
      );
    }
  }

  private static isParticipant(
    userId: string,
    context: { participantAId: string; participantBId: string },
  ): boolean {
    return context.participantAId === userId || context.participantBId === userId;
  }
}
