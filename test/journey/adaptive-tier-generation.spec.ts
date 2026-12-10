import { GenerateAdaptiveTierQuestionsUseCase } from '../../src/modules/journey/application/use-cases/generate-adaptive-tier-questions.use-case';
import { GeneratedTierQuestionSpec } from '../../src/modules/journey/domain/entities/journey-types';
import {
  DailyTierLimitPolicy,
  JourneyChapterPolicy,
} from '../../src/modules/journey/domain/policies/journey-chapter.policy';
import { IAiTierQuestionGeneratorPort } from '../../src/modules/journey/domain/ports/ai-tier-question-generator.port';
import { IJourneyQuestionRepository } from '../../src/modules/journey/domain/ports/journey-question.repository.port';
import { IJourneyRepository } from '../../src/modules/journey/domain/ports/journey.repository.port';
import { LlmTierQuestionGeneratorAdapter } from '../../src/modules/journey/infrastructure/adapters/llm-tier-question-generator.adapter';
import { IIdGenerator } from '../../src/shared/domain/ports/id-generator.port';
import { LlmJsonClient } from '../../src/shared/infrastructure/ai/llm-json.client';

function makeSpec(index: number): GeneratedTierQuestionSpec {
  return {
    code: `T2_GEN_${index}`,
    category: index % 2 === 0 ? 'HUMOR_AND_FUN' : 'SCENARIOS_AND_DILEMMAS',
    questionType: index === 10 ? 'OPEN_TEXT' : 'CHOICE_WITH_NOTE',
    withFaith: {
      promptText: `Question foi générée #${index}`,
      helperText: null,
      options:
        index === 10
          ? []
          : [
              { optionKey: 'OPTION_1', label: 'Oui ensemble', orderIndex: 1 },
              { optionKey: 'OPTION_2', label: 'À discuter', orderIndex: 2 },
            ],
    },
    withoutFaith: {
      promptText: `Question sans foi générée #${index}`,
      helperText: null,
      options:
        index === 10
          ? []
          : [
              { optionKey: 'OPTION_1', label: 'Oui ensemble', orderIndex: 1 },
              { optionKey: 'OPTION_2', label: 'À discuter', orderIndex: 2 },
            ],
    },
  };
}

describe('JourneyChapters, DailyTierLimitPolicy & AdaptiveTierGeneration', () => {
  const JOURNEY_ID = '11111111-1111-4111-8111-111111111111';
  const TIER_2_ID = '22222222-2222-4222-8222-222222222222';
  let seq = 0;
  const idGen: IIdGenerator = {
    nextUuid: () => {
      seq += 1;
      return `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
    },
  };

  it('maps tiers 1..30 across 6 chapters of 5 tiers each', () => {
    expect(JourneyChapterPolicy.getChapterForTier(1).chapterNumber).toBe(1);
    expect(JourneyChapterPolicy.getChapterForTier(5).chapterNumber).toBe(1);
    expect(JourneyChapterPolicy.getChapterForTier(6).chapterNumber).toBe(2);
    expect(JourneyChapterPolicy.getChapterForTier(15).chapterNumber).toBe(3);
    expect(JourneyChapterPolicy.getChapterForTier(30).chapterNumber).toBe(6);
  });

  it('computes 2-tiers-per-day UTC limit accurately', () => {
    const now = new Date('2026-12-10T15:00:00.000Z');
    const underLimit = DailyTierLimitPolicy.computeDailyStatus(
      [
        {
          status: 'COMPLETED',
          unlockedAt: new Date('2026-12-10T08:00:00.000Z'),
          completedAt: new Date('2026-12-10T09:00:00.000Z'),
        },
      ],
      now,
    );
    expect(underLimit.dailyTiersCompletedCount).toBe(1);
    expect(underLimit.dailyLimitReached).toBe(false);
    expect(underLimit.nextTierAvailableAt).toBeNull();

    const atLimit = DailyTierLimitPolicy.computeDailyStatus(
      [
        {
          status: 'COMPLETED',
          unlockedAt: new Date('2026-12-10T08:00:00.000Z'),
          completedAt: new Date('2026-12-10T09:00:00.000Z'),
        },
        {
          status: 'COMPLETED',
          unlockedAt: new Date('2026-12-10T10:00:00.000Z'),
          completedAt: new Date('2026-12-10T11:00:00.000Z'),
        },
        {
          status: 'IN_PROGRESS',
          unlockedAt: new Date('2026-12-11T00:00:00.000Z'),
          completedAt: null,
        },
      ],
      now,
    );
    expect(atLimit.dailyTiersCompletedCount).toBe(2);
    expect(atLimit.dailyLimitReached).toBe(true);
    expect(atLimit.nextTierAvailableAt?.toISOString()).toBe('2026-12-11T00:00:00.000Z');
  });

  it('GenerateAdaptiveTierQuestionsUseCase skips generation when target tier already has 10 questions (idempotent)', async () => {
    const journeyRepo = {
      findAdaptiveGenerationContext: jest.fn().mockResolvedValue({
        journey: {
          id: JOURNEY_ID,
          mode: 'DATING',
          faithMode: 'WITHOUT_FAITH',
        },
        targetTier: {
          id: TIER_2_ID,
          tierNumber: 2,
          existingQuestionsCount: 10,
        },
        previousTiers: [],
        existingPromptTexts: [],
        bothConsentedToAi: true,
      }),
    } as unknown as jest.Mocked<IJourneyRepository>;

    const questionRepo = {
      saveGeneratedTierQuestions: jest.fn(),
    } as unknown as jest.Mocked<IJourneyQuestionRepository>;

    const aiGenerator: jest.Mocked<IAiTierQuestionGeneratorPort> = {
      generateQuestionsForTier: jest.fn(),
    };

    const useCase = new GenerateAdaptiveTierQuestionsUseCase(
      journeyRepo,
      questionRepo,
      aiGenerator,
      idGen,
    );

    const res = await useCase.execute({ journeyId: JOURNEY_ID, targetTierNumber: 2 });
    expect(res).toEqual({ generated: false, usedAi: false, questionsCount: 10 });
    expect(aiGenerator.generateQuestionsForTier).not.toHaveBeenCalled();
    expect(questionRepo.saveGeneratedTierQuestions).not.toHaveBeenCalled();
  });

  it('GenerateAdaptiveTierQuestionsUseCase forwards bothConsentedToAi and saves 10 dual-variant questions', async () => {
    const journeyRepo = {
      findAdaptiveGenerationContext: jest.fn().mockResolvedValue({
        journey: {
          id: JOURNEY_ID,
          mode: 'DATING',
          faithMode: 'WITH_FAITH',
        },
        targetTier: {
          id: TIER_2_ID,
          tierNumber: 2,
          existingQuestionsCount: 0,
        },
        previousTiers: [
          {
            tierNumber: 1,
            summaryText: 'Belle complicité initiale.',
            pairs: [],
          },
        ],
        existingPromptTexts: ['Déjà posée'],
        bothConsentedToAi: false,
      }),
    } as unknown as jest.Mocked<IJourneyRepository>;

    const questionRepo = {
      saveGeneratedTierQuestions: jest.fn().mockResolvedValue(true),
    } as unknown as jest.Mocked<IJourneyQuestionRepository>;

    const aiGenerator: jest.Mocked<IAiTierQuestionGeneratorPort> = {
      generateQuestionsForTier: jest.fn().mockResolvedValue({
        questions: Array.from({ length: 10 }, (_, idx) => makeSpec(idx + 1)),
        usedAi: false,
      }),
    };

    const useCase = new GenerateAdaptiveTierQuestionsUseCase(
      journeyRepo,
      questionRepo,
      aiGenerator,
      idGen,
    );

    const res = await useCase.execute({ journeyId: JOURNEY_ID, targetTierNumber: 2 });
    expect(res).toEqual({ generated: true, usedAi: false, questionsCount: 10 });
    expect(aiGenerator.generateQuestionsForTier).toHaveBeenCalledWith(
      expect.objectContaining({
        targetTierNumber: 2,
        questionsCount: 10,
      }),
      false,
    );
    expect(questionRepo.saveGeneratedTierQuestions).toHaveBeenCalledWith(
      expect.objectContaining({
        journeyId: JOURNEY_ID,
        tierProgressId: TIER_2_ID,
        tierNumber: 2,
        isAiGenerated: false,
      }),
    );
  });

  it('LlmTierQuestionGeneratorAdapter falls back cleanly to 10 dual-variant French questions when external AI is disabled or unconfigured', async () => {
    const llmStub = {
      isConfigured: false,
      generateJson: jest.fn(),
    } as unknown as LlmJsonClient;

    const adapter = new LlmTierQuestionGeneratorAdapter(llmStub);
    const result = await adapter.generateQuestionsForTier(
      {
        journeyId: JOURNEY_ID,
        targetTierNumber: 4,
        mode: 'FRIENDSHIP',
        faithMode: 'WITH_FAITH',
        chapter: JourneyChapterPolicy.getChapterForTier(4),
        previousTiers: [],
        existingPromptTexts: [],
        questionsCount: 10,
      },
      true,
    );

    expect(result.usedAi).toBe(false);
    expect(result.questions).toHaveLength(10);
    for (const q of result.questions) {
      expect(q.withFaith.promptText.length).toBeGreaterThan(5);
      expect(q.withoutFaith.promptText.length).toBeGreaterThan(5);
    }
    expect(llmStub.generateJson).not.toHaveBeenCalled();
  });
});
