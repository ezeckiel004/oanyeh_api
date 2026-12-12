import { IIdGenerator } from '../../../../shared/domain/ports/id-generator.port';
import { JourneyChapterPolicy } from '../../domain/policies/journey-chapter.policy';
import { IAiTierQuestionGeneratorPort } from '../../domain/ports/ai-tier-question-generator.port';
import { IJourneyQuestionRepository } from '../../domain/ports/journey-question.repository.port';
import { IJourneyRepository } from '../../domain/ports/journey.repository.port';
import {
  MAX_TIER_NUMBER,
  MIN_TIER_NUMBER,
  normalizeUuid,
  questionsCountForTier,
} from '../../domain/value-objects/tier-number.vo';

export interface GenerateAdaptiveTierQuestionsInput {
  journeyId: string;
  targetTierNumber: number;
}

export interface GenerateAdaptiveTierQuestionsOutput {
  generated: boolean;
  usedAi: boolean;
  questionsCount: number;
}

export class GenerateAdaptiveTierQuestionsUseCase {
  constructor(
    private readonly journeyRepo: IJourneyRepository,
    private readonly questionRepo: IJourneyQuestionRepository,
    private readonly aiGenerator: IAiTierQuestionGeneratorPort,
    private readonly idGenerator: IIdGenerator,
  ) {}

  async execute(
    input: GenerateAdaptiveTierQuestionsInput,
  ): Promise<GenerateAdaptiveTierQuestionsOutput> {
    const journeyId = normalizeUuid(input.journeyId);
    const tierNumber = input.targetTierNumber;

    if (!Number.isInteger(tierNumber) || tierNumber < MIN_TIER_NUMBER || tierNumber > MAX_TIER_NUMBER) {
      return { generated: false, usedAi: false, questionsCount: 0 };
    }

    const context = await this.journeyRepo.findAdaptiveGenerationContext(journeyId, tierNumber);
    if (!context || !context.targetTier) {
      return { generated: false, usedAi: false, questionsCount: 0 };
    }

    const targetQuestionsCount = questionsCountForTier(tierNumber);
    if (context.targetTier.existingQuestionsCount >= targetQuestionsCount) {
      return {
        generated: false,
        usedAi: false,
        questionsCount: context.targetTier.existingQuestionsCount,
      };
    }

    const chapter = JourneyChapterPolicy.getChapterForTier(tierNumber);
    const batch = await this.aiGenerator.generateQuestionsForTier(
      {
        journeyId,
        targetTierNumber: tierNumber,
        mode: context.journey.mode,
        faithMode: context.journey.faithMode,
        chapter,
        previousTiers: context.previousTiers,
        existingPromptTexts: context.existingPromptTexts,
        questionsCount: targetQuestionsCount,
      },
      context.bothConsentedToAi,
    );

    const saved = await this.questionRepo.saveGeneratedTierQuestions({
      journeyId,
      tierProgressId: context.targetTier.id,
      tierNumber,
      questions: batch.questions,
      isAiGenerated: batch.usedAi,
      generateUuid: () => this.idGenerator.nextUuid(),
    });

    return {
      generated: saved,
      usedAi: batch.usedAi,
      questionsCount: batch.questions.length,
    };
  }
}
