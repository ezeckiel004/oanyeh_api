import {
  AdaptivePreviousTierSummary,
  FaithPreference,
  GeneratedTierQuestionSpec,
  MatchMode,
} from '../entities/journey-types';
import { JourneyChapterMeta } from '../policies/journey-chapter.policy';

export interface AdaptiveTierGenerationInput {
  journeyId: string;
  targetTierNumber: number;
  mode: MatchMode;
  faithMode: FaithPreference;
  chapter: JourneyChapterMeta;
  previousTiers: AdaptivePreviousTierSummary[];
  existingPromptTexts: string[];
  questionsCount: number;
}

export interface GeneratedTierBatchResult {
  questions: GeneratedTierQuestionSpec[];
  usedAi: boolean;
}

export interface IAiTierQuestionGeneratorPort {
  generateQuestionsForTier(
    input: AdaptiveTierGenerationInput,
    allowExternalAi: boolean,
  ): Promise<GeneratedTierBatchResult>;
}
