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
    _allowExternalAi: boolean,
  ): Promise<GeneratedTierBatchResult> {
    // R3/R5/R7 safety: adaptive tier generation uses only anonymized Q&A patterns
    // (zero PII), outputs dual faith/non-faith variants (R3), and enforces a
    // non-judgmental tone (R5), so we always adapt via Gemini when configured.
    if (!this.llmClient.isConfigured) {
      return this.buildFallbackResult(input, 'unconfigured', {
        isConfigured: this.llmClient.isConfigured,
      });
    }

    const systemPrompt = buildQuestionGeneratorSystemPrompt(input);
    const baseUserPrompt = buildQuestionGeneratorUserPrompt(input);
    let lastFailureReason: 'empty_sanitized' | 'provider_error' = 'provider_error';
    let lastErrorMessage: string | undefined;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const userPrompt =
        attempt === 0
          ? baseUserPrompt
          : `${baseUserPrompt}\n\nRAPPEL STRICT : retourne exactement ${input.questionsCount} questions valides en JSON pur (2 OPEN_TEXT et ${Math.max(0, input.questionsCount - 2)} SINGLE_CHOICE/CHOICE_WITH_NOTE avec 3 à 4 options), chacune avec withFaith et withoutFaith.`;

      try {
        const response = await this.llmClient.generateJson<RawAiResponse>({
          systemPrompt,
          userPrompt,
          temperature: 0.78,
          maxOutputTokens: 8192,
          timeoutMs: 35000,
        });

        const rawList = Array.isArray(response?.questions) ? response.questions : [];
        const sanitized = sanitizeGeneratedQuestions(
          rawList,
          input.targetTierNumber,
          input.existingPromptTexts,
          input.questionsCount,
        );

        if (sanitized.length === 0) {
          lastFailureReason = 'empty_sanitized';
          lastErrorMessage = undefined;
          continue;
        }

        this.logger?.log(
          {
            event: 'journey.ai_questions_generated',
            tierNumber: input.targetTierNumber,
            count: sanitized.length,
            historyTiersCount: input.previousTiers.length,
          },
          LlmTierQuestionGeneratorAdapter.name,
        );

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
        lastFailureReason = 'provider_error';
        lastErrorMessage = error instanceof Error ? error.message.slice(0, 300) : 'Unknown error';
      }
    }

    return this.buildFallbackResult(
      input,
      lastFailureReason,
      lastErrorMessage ? { errorMessage: lastErrorMessage } : {},
    );
  }

  private buildFallbackResult(
    input: AdaptiveTierGenerationInput,
    reason: string,
    extra: Record<string, unknown> = {},
  ): GeneratedTierBatchResult {
    this.logger?.warn(
      {
        event: 'journey.ai_questions_fallback',
        reason,
        tierNumber: input.targetTierNumber,
        ...extra,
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

function buildQuestionGeneratorSystemPrompt(input: AdaptiveTierGenerationInput): string {
  const choiceCount = Math.max(0, input.questionsCount - 2);
  return [
    'Tu es le concepteur créatif d’OANYEH, une application francophone de rencontres sérieuses et d’amitiés profondes.',
    `Tu génères les ${input.questionsCount} questions du Palier ${input.targetTierNumber}/30 (Chapitre ${input.chapter.chapterNumber} : "${input.chapter.chapterTitle}" — ${input.chapter.focusDescription}).`,
    `Mode du duo : ${input.mode === 'DATING' ? 'Rencontre amoureuse sérieuse' : 'Amitié durable'}.`,
    'ANALYSE ADAPTATIVE OBLIGATOIRE (à partir de `completedHistory`) :',
    '- Lis attentivement le `summaryText` et chaque paire Q&R (`promptText`, `participantAAnswer`, `participantBAnswer`) des paliers précédents.',
    '- Repère précisément où Participant A et Participant B ont CONVERGÉ (élans communs, humour partagé, valeurs proches) ET où ils ont DIFFÉRÉ (contrastes, nuances, zones de curiosité).',
    `- Fais en sorte que les ${input.questionsCount} nouvelles questions du Palier ${input.targetTierNumber} rebondissent directement, avec finesse et surprise, sur ce qui vient d’être révélé (sans copier les anciennes formulations).`,
    'STYLE & VARIÉTÉ :',
    '- Mélange au moins 2 questions drôles/comiques (`HUMOR_AND_FUN` >= 2), au moins 2 scénarios ou dilemmes créatifs (`SCENARIOS_AND_DILEMMAS` >= 2), plus des questions sur la vie quotidienne (`DAILY_LIFE`), les projets d’avenir (`FUTURE_PLANS`), les valeurs (`VALUES`), la vision du lien (`RELATIONSHIP_VISION`) et la communication (`COMMUNICATION`).',
    `- Inclus exactement 2 questions \`OPEN_TEXT\` (avec \`options: []\`) et ${choiceCount} questions \`SINGLE_CHOICE\` ou \`CHOICE_WITH_NOTE\` (avec 3 à 4 options claires, concrètes et contrastées).`,
    '- RÈGLE R3 : Chaque question DOIT inclure DEUX variantes complètes : `withFaith` (sensible à une démarche de foi/spiritualité) et `withoutFaith` (neutre/universelle).',
    '- RÈGLE R5 : Ton chaleureux, curieux, joueur et non-jugeant — jamais de verdict moral ni de terme discriminant.',
    '- RÈGLE R7 : Zéro donnée personnelle (PII), n’invente JAMAIS de prénoms.',
    '- Ne répète aucune question présente dans `avoidExistingPrompts`.',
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
  const completedHistory = input.previousTiers.slice(-3).map((tier) => ({
    tierNumber: tier.tierNumber,
    summaryText: tier.summaryText,
    pairs: tier.pairs.map((pair) => ({
      category: pair.category,
      promptText: pair.promptText,
      participantAAnswer: pair.participantAAnswer,
      participantBAnswer: pair.participantBAnswer,
    })),
  }));

  return JSON.stringify({
    targetTierNumber: input.targetTierNumber,
    mode: input.mode,
    faithMode: input.faithMode,
    chapter: {
      chapterNumber: input.chapter.chapterNumber,
      chapterTitle: input.chapter.chapterTitle,
      focusDescription: input.chapter.focusDescription,
    },
    completedHistory,
    avoidExistingPrompts: input.existingPromptTexts.slice(-30),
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
