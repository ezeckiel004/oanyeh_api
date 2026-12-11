import { LlmJsonClient } from '../../../../shared/infrastructure/ai/llm-json.client';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import {
  GeneratedQuestionOptionSpec,
  GeneratedTierQuestionSpec,
  QuestionCategory,
  QuestionType,
} from '../../domain/entities/journey-types';
import { FallbackTierQuestionBank } from '../../domain/policies/fallback-tier-question-bank';
import {
  AdaptiveTierGenerationInput,
  GeneratedTierBatchResult,
  IAiTierQuestionGeneratorPort,
} from '../../domain/ports/ai-tier-question-generator.port';

interface RawAiOption {
  optionKey?: unknown;
  label?: unknown;
  orderIndex?: unknown;
}

interface RawAiVariant {
  promptText?: unknown;
  helperText?: unknown;
  options?: unknown;
}

interface RawAiQuestion {
  category?: unknown;
  questionType?: unknown;
  withFaith?: RawAiVariant;
  withoutFaith?: RawAiVariant;
}

interface RawAiResponse {
  questions?: unknown;
}

const VALID_CATEGORIES = new Set<QuestionCategory>([
  'DAILY_LIFE',
  'VALUES',
  'COMMUNICATION',
  'RELATIONSHIP_VISION',
  'FAITH_AND_MEANING',
  'FUTURE_PLANS',
  'HUMOR_AND_FUN',
  'SCENARIOS_AND_DILEMMAS',
]);

const VALID_TYPES = new Set<QuestionType>([
  'CHOICE_WITH_NOTE',
  'SINGLE_CHOICE',
  'OPEN_TEXT',
]);

const FORBIDDEN_TERMS = [
  'incompatible',
  'toxique',
  'péché',
  'mauvais choix',
  'inapte',
  'red flag',
  'note de conformité',
  'verdict',
];

export class LlmTierQuestionGeneratorAdapter implements IAiTierQuestionGeneratorPort {
  constructor(
    private readonly llmClient: LlmJsonClient,
    private readonly logger?: PiiRedactingLogger,
  ) {}

  async generateQuestionsForTier(
    input: AdaptiveTierGenerationInput,
    allowExternalAi: boolean,
  ): Promise<GeneratedTierBatchResult> {
    if (!allowExternalAi || !this.llmClient.isConfigured) {
      this.logger?.warn(
        {
          event: 'journey.ai_questions_fallback',
          reason: 'consent_or_unconfigured',
          tierNumber: input.targetTierNumber,
          allowExternalAi,
          isConfigured: this.llmClient.isConfigured,
        },
        LlmTierQuestionGeneratorAdapter.name,
      );
      return {
        questions: FallbackTierQuestionBank.selectQuestions({
          targetTierNumber: input.targetTierNumber,
          chapterNumber: input.chapter.chapterNumber,
          existingPromptTexts: input.existingPromptTexts,
          count: input.questionsCount,
        }),
        usedAi: false,
      };
    }

    try {
      const response = await this.llmClient.generateJson<RawAiResponse>({
        systemPrompt: buildQuestionGeneratorSystemPrompt(input),
        userPrompt: buildQuestionGeneratorUserPrompt(input),
        temperature: 0.75,
        maxOutputTokens: 6000,
        timeoutMs: 25000,
      });

      const rawList = Array.isArray(response?.questions) ? response.questions : [];
      const sanitized = sanitizeGeneratedQuestions(
        rawList,
        input.targetTierNumber,
        input.existingPromptTexts,
        input.questionsCount,
      );

      if (sanitized.length === 0) {
        this.logger?.warn(
          {
            event: 'journey.ai_questions_fallback',
            reason: 'empty_sanitized',
            tierNumber: input.targetTierNumber,
          },
          LlmTierQuestionGeneratorAdapter.name,
        );
        return {
          questions: FallbackTierQuestionBank.selectQuestions({
            targetTierNumber: input.targetTierNumber,
            chapterNumber: input.chapter.chapterNumber,
            existingPromptTexts: input.existingPromptTexts,
            count: input.questionsCount,
          }),
          usedAi: false,
        };
      }

      if (sanitized.length < input.questionsCount) {
        const usedPrompts = [
          ...input.existingPromptTexts,
          ...sanitized.map((q) => q.withoutFaith.promptText),
        ];
        const extras = FallbackTierQuestionBank.selectQuestions({
          targetTierNumber: input.targetTierNumber,
          chapterNumber: input.chapter.chapterNumber,
          existingPromptTexts: usedPrompts,
          count: input.questionsCount - sanitized.length,
        });
        return {
          questions: [...sanitized, ...extras],
          usedAi: true,
        };
      }

      return {
        questions: sanitized,
        usedAi: true,
      };
    } catch (error: unknown) {
      this.logger?.warn(
        {
          event: 'journey.ai_questions_fallback',
          reason: 'provider_error',
          tierNumber: input.targetTierNumber,
          errorMessage: error instanceof Error ? error.message.slice(0, 300) : 'Unknown error',
        },
        LlmTierQuestionGeneratorAdapter.name,
      );
      return {
        questions: FallbackTierQuestionBank.selectQuestions({
          targetTierNumber: input.targetTierNumber,
          chapterNumber: input.chapter.chapterNumber,
          existingPromptTexts: input.existingPromptTexts,
          count: input.questionsCount,
        }),
        usedAi: false,
      };
    }
  }
}

function buildQuestionGeneratorSystemPrompt(input: AdaptiveTierGenerationInput): string {
  return [
    'Tu es le concepteur créatif d’OANYEH, une application francophone de rencontres sérieuses et d’amitiés profondes.',
    `Tu génères les ${input.questionsCount} questions du Palier ${input.targetTierNumber}/30 (Chapitre ${input.chapter.chapterNumber} : "${input.chapter.chapterTitle}" — ${input.chapter.focusDescription}).`,
    `Mode du duo : ${input.mode === 'DATING' ? 'Rencontre amoureuse sérieuse' : 'Amitié durable'}.`,
    'STYLE & VARIÉTÉ :',
    '- Crée des questions captivantes, drôles, comiques, imaginatives et profondes qui s’appuient subtilement sur ce que Participant A et Participant B ont déjà révélé aux paliers précédents.',
    '- Mélange au moins 2 questions drôles/comiques (HUMOR_AND_FUN), 2 scénarios/dilemmes créatifs (SCENARIOS_AND_DILEMMAS), des questions de vie quotidienne/futur/valeurs/communication, avec 2 questions OPEN_TEXT et 8 questions SINGLE_CHOICE ou CHOICE_WITH_NOTE (3 à 4 options claires).',
    '- N’invente JAMAIS les prénoms ni ne mentionne de données personnelles (R7).',
    '- RÈGLE R3 : Chaque question DOIT inclure DEUX variantes complètes : `withFaith` (sensible à une démarche de foi/spiritualité) et `withoutFaith` (neutre/universelle).',
    '- RÈGLE R5 : Ton bienveillant, curieux et joueur — jamais de jugement moral ni de terme discriminant.',
    '- Ne répète aucune question déjà posée.',
    'Réponds UNIQUEMENT en JSON valide sans markdown avec la structure :',
    '{',
    '  "questions": [',
    '    {',
    '      "category": "HUMOR_AND_FUN" | "SCENARIOS_AND_DILEMMAS" | "DAILY_LIFE" | "VALUES" | "COMMUNICATION" | "RELATIONSHIP_VISION" | "FAITH_AND_MEANING" | "FUTURE_PLANS",',
    '      "questionType": "SINGLE_CHOICE" | "CHOICE_WITH_NOTE" | "OPEN_TEXT",',
    '      "withFaith": { "promptText": "...", "helperText": "..." | null, "options": [{ "optionKey": "OPT_1", "label": "...", "orderIndex": 1 }] },',
    '      "withoutFaith": { "promptText": "...", "helperText": "..." | null, "options": [{ "optionKey": "OPT_1", "label": "...", "orderIndex": 1 }] }',
    '    }',
    '  ]',
    '}',
  ].join('\n');
}

function buildQuestionGeneratorUserPrompt(input: AdaptiveTierGenerationInput): string {
  return JSON.stringify({
    targetTierNumber: input.targetTierNumber,
    chapter: input.chapter.chapterTitle,
    completedHistory: input.previousTiers.slice(-3),
    avoidExistingPrompts: input.existingPromptTexts.slice(-25),
    requestedQuestionsCount: input.questionsCount,
  });
}

function sanitizeGeneratedQuestions(
  rawList: unknown[],
  tierNumber: number,
  existingPrompts: readonly string[],
  limit: number,
): GeneratedTierQuestionSpec[] {
  const usedPrompts = new Set(existingPrompts.map((p) => p.trim().toLowerCase()));
  const result: GeneratedTierQuestionSpec[] = [];

  for (let i = 0; i < rawList.length && result.length < limit; i += 1) {
    const raw = rawList[i] as RawAiQuestion;
    if (!raw || typeof raw !== 'object') {
      continue;
    }

    const category = VALID_CATEGORIES.has(raw.category as QuestionCategory)
      ? (raw.category as QuestionCategory)
      : 'HUMOR_AND_FUN';
    const questionType = VALID_TYPES.has(raw.questionType as QuestionType)
      ? (raw.questionType as QuestionType)
      : 'SINGLE_CHOICE';

    const withFaith = sanitizeVariant(raw.withFaith, questionType);
    const withoutFaith = sanitizeVariant(raw.withoutFaith, questionType);
    if (!withFaith || !withoutFaith) {
      continue;
    }

    const normalizedPrompt = withoutFaith.promptText.toLowerCase();
    if (usedPrompts.has(normalizedPrompt)) {
      continue;
    }

    const combinedText = `${withFaith.promptText} ${withoutFaith.promptText} ${withFaith.options.map((o) => o.label).join(' ')} ${withoutFaith.options.map((o) => o.label).join(' ')}`.toLowerCase();
    if (FORBIDDEN_TERMS.some((term) => combinedText.includes(term))) {
      continue;
    }

    usedPrompts.add(normalizedPrompt);
    const shortUid = Math.random().toString(36).slice(2, 8).toUpperCase();
    result.push({
      code: `T${tierNumber}_AI_${shortUid}_${result.length + 1}`.slice(0, 64),
      category,
      questionType,
      withFaith,
      withoutFaith,
    });
  }

  return result;
}

function sanitizeVariant(
  raw: RawAiVariant | undefined,
  questionType: QuestionType,
): {
  promptText: string;
  helperText: string | null;
  options: GeneratedQuestionOptionSpec[];
} | null {
  if (!raw || typeof raw !== 'object' || typeof raw.promptText !== 'string') {
    return null;
  }

  const promptText = raw.promptText.trim().slice(0, 500);
  if (promptText.length < 8) {
    return null;
  }

  const helperText =
    typeof raw.helperText === 'string' && raw.helperText.trim().length > 0
      ? raw.helperText.trim().slice(0, 300)
      : null;

  if (questionType === 'OPEN_TEXT') {
    return { promptText, helperText, options: [] };
  }

  const rawOptions = Array.isArray(raw.options) ? (raw.options as RawAiOption[]) : [];
  const options: GeneratedQuestionOptionSpec[] = [];
  const seenKeys = new Set<string>();

  for (let idx = 0; idx < rawOptions.length && options.length < 4; idx += 1) {
    const item = rawOptions[idx];
    if (!item || typeof item.label !== 'string') {
      continue;
    }
    const label = item.label.trim().slice(0, 160);
    if (label.length === 0) {
      continue;
    }
    const baseKey =
      typeof item.optionKey === 'string' && item.optionKey.trim().length > 0
        ? item.optionKey
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_]/g, '_')
            .slice(0, 56)
        : `OPT_${options.length + 1}`;
    const optionKey = seenKeys.has(baseKey) ? `OPT_${options.length + 1}` : baseKey;
    seenKeys.add(optionKey);

    options.push({
      optionKey,
      label,
      orderIndex: options.length + 1,
    });
  }

  if (options.length < 2) {
    return null;
  }

  return { promptText, helperText, options };
}
