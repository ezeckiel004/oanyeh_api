import {
  ProjectedAnswerItem,
  ProjectedTierRevelation,
} from '../../domain/policies/revelation.policy';
import { SubmitAnswerTxOutcome } from '../../domain/ports/answers-unit-of-work.port';
import { AnswerPublicOutput, SubmitAnswerOutput, TierRevelationOutput } from '../dtos/answers.dtos';

export class AnswersViewMapper {
  /**
   * R1 invariant: maps ONLY the caller's own answer and tier progress flags.
   */
  static toSubmitAnswerOutput(outcome: SubmitAnswerTxOutcome): SubmitAnswerOutput {
    return {
      myAnswer: {
        answerId: outcome.myAnswer.answerId,
        selectedOptionKey: outcome.myAnswer.selectedOptionKey,
        selectedOptionLabel: outcome.myAnswer.selectedOptionLabel,
        textResponse: outcome.myAnswer.textResponse,
        submittedAt: outcome.myAnswer.submittedAt.toISOString(),
      },
      tierNumber: outcome.tierNumber,
      tierStatus: outcome.tierStatus,
      myAnsweredCount: outcome.myAnsweredCount,
      totalQuestions: outcome.totalQuestions,
      justRevealed: outcome.justRevealed,
      nextTierUnlocked: outcome.nextTierUnlocked,
      unlockedTierNumber: outcome.unlockedTierNumber,
      nextTierAvailableAt: outcome.nextTierAvailableAt
        ? outcome.nextTierAvailableAt.toISOString()
        : null,
    };
  }

  static toTierRevelationOutput(projected: ProjectedTierRevelation): TierRevelationOutput {
    return {
      journeyId: projected.journeyId,
      tierNumber: projected.tierNumber,
      totalTiers: projected.totalTiers,
      revealedAt: projected.revealedAt.toISOString(),
      nextTierUnlocked: projected.nextTierUnlocked,
      nextTierNumber: projected.nextTierNumber,
      nextTierAvailableAt: projected.nextTierAvailableAt
        ? projected.nextTierAvailableAt.toISOString()
        : null,
      items: projected.items.map((item) => ({
        journeyQuestionId: item.journeyQuestionId,
        orderIndex: item.orderIndex,
        category: item.category,
        promptText: item.promptText,
        myAnswer: AnswersViewMapper.toProjectedAnswerOutput(item.myAnswer),
        partnerAnswer: AnswersViewMapper.toProjectedAnswerOutput(item.partnerAnswer),
      })),
    };
  }

  private static toProjectedAnswerOutput(item: ProjectedAnswerItem): AnswerPublicOutput {
    return {
      answerId: item.answerId,
      selectedOptionKey: item.selectedOptionKey,
      selectedOptionLabel: item.selectedOptionLabel,
      textResponse: item.textResponse,
      submittedAt: item.submittedAt.toISOString(),
    };
  }
}
