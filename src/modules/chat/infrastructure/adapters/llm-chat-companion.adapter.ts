import { AiChatPromptKind } from '../../domain/entities/chat-types';
import { LlmJsonClient } from '../../../../shared/infrastructure/ai/llm-json.client';
import { PiiRedactingLogger } from '../../../../shared/infrastructure/logging/pii-redacting.logger';
import {
  GenerateChatCompanionMessageInput,
  IAiChatCompanionPort,
} from '../../domain/ports/ai-chat-companion.port';

const FORBIDDEN_VERDICT_TERMS = [
  'incompatible',
  'toxique',
  'péché',
  'mauvais choix',
  'inapte',
  'red flag',
  'verdict',
];

const NUDGE_MAX_CHARS = 220;
const STANDARD_MAX_CHARS = 320;
const CUSTOM_MAX_CHARS = 750;

export class LlmChatCompanionAdapter implements IAiChatCompanionPort {
  constructor(
    private readonly llmClient: LlmJsonClient,
    private readonly logger?: PiiRedactingLogger,
  ) {}

  async generateReply(input: GenerateChatCompanionMessageInput): Promise<string> {
    if (!this.llmClient.isConfigured) {
      this.logger?.warn(
        {
          event: 'chat.ai_companion_fallback',
          reason: 'unconfigured',
          promptKind: input.promptKind,
          bothConsentedToAi: input.context.bothConsentedToAi,
          isConfigured: false,
        },
        LlmChatCompanionAdapter.name,
      );
      return buildHeuristicReply(input);
    }

    const systemPrompt = buildChatSystemPrompt(input);
    const userPrompt = buildChatUserPrompt(input);
    const maxChars = maxCharsForPromptKind(input.promptKind);
    const maxOutputTokens =
      input.promptKind === 'GENTLE_NUDGE' ? 180 : input.promptKind === 'CUSTOM' ? 520 : 260;

    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const retrySuffix =
          attempt === 0
            ? ''
            : `\nContrainte importante : réponds en français parlé naturel (${maxChars} caractères max), sans aucun mot de jugement ni formule robotique.`;
        const reply = await this.llmClient.generateText({
          systemPrompt: `${systemPrompt}${retrySuffix}`,
          userPrompt,
          temperature: 0.85,
          maxOutputTokens,
          timeoutMs: 22000,
        });

        const cleaned = cleanAndCapModelReply(reply, maxChars);
        if (isAcceptableReply(cleaned)) {
          this.logger?.log(
            {
              event: 'chat.ai_companion_generated',
              promptKind: input.promptKind,
              usedSummaries: input.context.completedSummaries.length > 0,
              usedHighlights:
                (
                  input.context.allCompletedTierHistory ??
                  input.context.latestCompletedTierHighlights ??
                  []
                ).length > 0,
              replyLength: cleaned.length,
            },
            LlmChatCompanionAdapter.name,
          );
          return cleaned;
        }
      }

      this.logger?.warn(
        {
          event: 'chat.ai_companion_fallback',
          reason: 'short_or_filtered',
          promptKind: input.promptKind,
        },
        LlmChatCompanionAdapter.name,
      );
      return buildHeuristicReply(input);
    } catch (error: unknown) {
      this.logger?.warn(
        {
          event: 'chat.ai_companion_fallback',
          reason: 'provider_error',
          promptKind: input.promptKind,
          errorMessage: error instanceof Error ? error.message.slice(0, 300) : 'Unknown error',
        },
        LlmChatCompanionAdapter.name,
      );
      return buildHeuristicReply(input);
    }
  }
}

function maxCharsForPromptKind(promptKind: AiChatPromptKind): number {
  if (promptKind === 'GENTLE_NUDGE') {
    return NUDGE_MAX_CHARS;
  }
  if (promptKind === 'CUSTOM') {
    return CUSTOM_MAX_CHARS;
  }
  return STANDARD_MAX_CHARS;
}

function cleanAndCapModelReply(rawReply: string, maxChars: number): string {
  const normalized = rawReply
    .replace(/^["«]+|["»]+$/g, '')
    .replace(/[*_`#]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  return capAtSentenceBoundary(normalized, maxChars);
}

function capAtSentenceBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }

  const slice = text.slice(0, maxChars);
  const minAcceptedBreak = Math.floor(maxChars * 0.4);
  let lastSentenceEnd = -1;

  for (let i = slice.length - 1; i >= minAcceptedBreak; i -= 1) {
    const ch = slice[i];
    if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
      lastSentenceEnd = i;
      break;
    }
  }

  if (lastSentenceEnd > 0) {
    return slice.slice(0, lastSentenceEnd + 1).trim();
  }

  const lastSpace = slice.lastIndexOf(' ', maxChars - 1);
  if (lastSpace > minAcceptedBreak) {
    return `${slice.slice(0, lastSpace).trim()}…`;
  }

  return `${slice.slice(0, maxChars - 1).trim()}…`;
}

function isAcceptableReply(cleaned: string): boolean {
  if (cleaned.length < 8) {
    return false;
  }
  const lower = cleaned.toLowerCase();
  return !FORBIDDEN_VERDICT_TERMS.some((term) => lower.includes(term));
}

function toReadableSpeaker(
  role: 'PARTICIPANT_A' | 'PARTICIPANT_B' | 'AI_COMPANION',
  context?: GenerateChatCompanionMessageInput['context'],
): string {
  switch (role) {
    case 'PARTICIPANT_A':
      return context?.participantADisplayName?.trim() || 'Membre A';
    case 'PARTICIPANT_B':
      return context?.participantBDisplayName?.trim() || 'Membre B';
    case 'AI_COMPANION':
      return 'Oanyeh';
  }
}

function buildChatSystemPrompt(input: GenerateChatCompanionMessageInput): string {
  const modeLabel =
    input.context.mode === 'DATING' ? 'rencontre sérieuse' : 'amitié durable';
  const maxChars = maxCharsForPromptKind(input.promptKind);
  const nameA = toReadableSpeaker('PARTICIPANT_A', input.context);
  const nameB = toReadableSpeaker('PARTICIPANT_B', input.context);

  const lengthRule =
    input.promptKind === 'CUSTOM'
      ? `- Si on te demande de rappeler une question ou les réponses d’un palier passé, retrouve la question exacte et les réponses de ${nameA} et ${nameB} dans \`completedTierQuestionsAndAnswers\` (STRICT MAX ${maxChars} caractères). Sinon, écris 1 à 2 phrases très courtes et naturelles.`
      : `- Écris 1 à 2 phrases très courtes et naturelles en français parlé du quotidien (STRICT MAX ${maxChars} caractères).`;

  return [
    'Tu es Oanyeh : un(e) vrai(e) ami(e) vif(ve), chaleureux(se), drôle et observateur(trice) dans la discussion d’un duo sur OANYEH — jamais un assistant robotique.',
    `Contexte : ${modeLabel}. Participants : ${nameA} et ${nameB}. Progression du parcours : ${input.context.completedTiersCount}/${input.context.totalTiers} paliers complétés.`,
    'TON & LONGUEUR (IMPÉRATIF) :',
    lengthRule,
    '- ZÉRO markdown, zéro puce, zéro formule figée ou robotique (« Je prends un moment pour… », « Votre échange est super vivant ! », « N’hésitez pas à… », « Bonne question ! »).',
    '- Ne répète jamais une tournure, blague ou question déjà présente dans `previousAiMessages`.',
    'OBJECTIF RELATIONNEL :',
    input.context.completedTiersCount === 0
      ? '- Aucun palier complété pour l’instant : reste léger(ère), réponds droit au but si on t’interpelle, ou glisse un clin d’œil complice pour lancer le Palier 1 sans insister.'
      : '- Tu disposes de tout l’historique révélé dans `completedTierQuestionsAndAnswers` et `completedSummaries` : appuie-toi sur un élément concret (point commun ou différence) pour les rapprocher, ou rappelle fidèlement la question et leurs deux réponses quand ils te le demandent.',
    'GARDE-FOUS :',
    '- R1 : Ne révèle ni n’invente aucune question ou réponse d’un palier non encore complété (en dehors de `completedTierQuestionsAndAnswers`).',
    '- R5 : Zéro jugement moral, zéro verdict, zéro note de compatibilité.',
    `- R7 : Utilise le vouvoiement collectif (« vous deux ») ou uniquement les prénoms/pseudos fournis (${nameA} et ${nameB}), sans jamais inventer de prénoms ni citer de données personnelles (email, téléphone).`,
  ].join('\n');
}

function buildChatUserPrompt(input: GenerateChatCompanionMessageInput): string {
  const hasCompletedTiers = input.context.completedTiersCount >= 1;
  const nameA = toReadableSpeaker('PARTICIPANT_A', input.context);
  const nameB = toReadableSpeaker('PARTICIPANT_B', input.context);

  const instruction = (() => {
    switch (input.promptKind) {
      case 'WELCOME':
        return 'Accueille-les en 1 à 2 phrases chaleureuses et simples, avec un petit clin d’œil pour briser la glace ou ouvrir le Palier 1.';
      case 'TIER_SUMMARY':
        return `Ils viennent de révéler le Palier ${input.focusTierNumber ?? input.context.completedTiersCount}. Réagis en 1 à 2 phrases sur une vraie convergence ou différence de ce palier pour lancer le débrief entre eux.`;
      case 'ICEBREAKER':
        return hasCompletedTiers
          ? 'Propose une piste de discussion directe et amusante inspirée de leur échange ou d’un détail de `completedTierQuestionsAndAnswers` / `completedSummaries`.'
          : 'Lance un brise-glace spontané et léger collé à l’ambiance de leurs messages récents.';
      case 'FUN_QUESTION':
        return 'Pose une question drôle ou un petit dilemme original (1 à 2 phrases max) dans le ton de leur conversation.';
      case 'JOURNEY_REFLECT':
        return hasCompletedTiers
          ? 'Rebondis sur un point précis où ils se rejoignent ou divergent dans `completedTierQuestionsAndAnswers` ou `completedSummaries` pour nourrir leur complicité.'
          : 'Rebondis sur ce qu’ils viennent de se dire et invite-les en douceur à tenter le Palier 1 pour se découvrir encore plus.';
      case 'GENTLE_NUDGE':
        return hasCompletedTiers
          ? 'Interviens brièvement (1 à 2 phrases, max 220 caractères) : rebondis sur `latestHumanMessage` et fais un pont naturel avec un point commun ou un écart concret tiré de `completedTierQuestionsAndAnswers` / `completedSummaries`.'
          : 'Interviens brièvement (1 à 2 phrases, max 220 caractères) : rebondis avec humour sur `latestHumanMessage` et glisse un clin d’œil léger pour lancer le Palier 1 sans forcer.';
      case 'CUSTOM':
        return `On t’interpelle directement (« ${(input.userPrompt ?? '').slice(0, 350)} »). Si on te demande de retrouver une question ou ce que chacun a répondu dans un palier précédent, cherche dans \`completedTierQuestionsAndAnswers\` et restitue fidèlement la question posée ainsi que la réponse de ${nameA} et celle de ${nameB}. Sinon, réponds directement avec esprit et naturel en 1 à 2 phrases courtes.`;
    }
  })();

  const recentSample = input.context.recentMessages.slice(-15);
  const recentMessages = recentSample.map((m) => ({
    speaker: toReadableSpeaker(m.senderRole, input.context),
    text: m.body.slice(0, 320),
  }));

  let latestHumanMessage: { speaker: string; text: string } | null = null;
  for (let i = recentSample.length - 1; i >= 0; i -= 1) {
    const candidate = recentSample[i];
    if (candidate.senderRole !== 'AI_COMPANION') {
      latestHumanMessage = {
        speaker: toReadableSpeaker(candidate.senderRole, input.context),
        text: candidate.body.slice(0, 350),
      };
      break;
    }
  }

  const previousAiMessages = recentSample
    .filter((m) => m.senderRole === 'AI_COMPANION')
    .slice(-5)
    .map((m) => m.body.slice(0, 260));

  const history =
    input.context.allCompletedTierHistory ??
    input.context.latestCompletedTierHighlights ??
    [];
  const completedTierQuestionsAndAnswers = history.map((item) => ({
    tierNumber: item.tierNumber,
    question: item.promptText,
    [nameA]: item.answerA,
    [nameB]: item.answerB,
    aligned: item.aligned,
  }));

  return JSON.stringify({
    instruction,
    participants: { memberA: nameA, memberB: nameB },
    completedTiersCount: input.context.completedTiersCount,
    totalTiers: input.context.totalTiers,
    completedSummaries: input.context.completedSummaries,
    completedTierQuestionsAndAnswers,
    latestHumanMessage,
    previousAiMessages,
    recentMessages,
  });
}

function pickFromPool(pool: readonly string[], seed: number): string {
  const index = Math.abs(seed) % pool.length;
  return pool[index] ?? pool[0];
}

function buildHeuristicReply(input: GenerateChatCompanionMessageInput): string {
  const summaries = input.context.completedSummaries;
  const latestSummary = summaries[summaries.length - 1];
  const highlights =
    input.context.latestCompletedTierHighlights ??
    input.context.allCompletedTierHistory ??
    [];
  const diverged = highlights.find((h) => !h.aligned);
  const aligned = highlights.find((h) => h.aligned);
  const topic =
    latestSummary?.topicsToExplore?.[0] ?? latestSummary?.sharedPoints?.[0] ?? null;
  const seed = input.context.totalMessagesCount + input.context.completedTiersCount;
  const maxChars = NUDGE_MAX_CHARS;

  const raw = (() => {
    switch (input.promptKind) {
      case 'WELCOME':
        return 'Salut vous deux ! Posez votre premier mot ici ou lancez le Palier 1 quand vous le sentez.';
      case 'TIER_SUMMARY': {
        const tier = input.focusTierNumber ?? input.context.completedTiersCount;
        if (diverged) {
          return `Palier ${tier} bouclé ! Vous n’avez pas tout à fait la même vision sur « ${diverged.promptText.slice(0, 60)} » — qui défend son camp ?`;
        }
        return topic
          ? `Palier ${tier} révélé ! Ce qui est ressorti sur « ${topic} » mérite bien un débrief : qu’est-ce qui vous a le plus surpris ?`
          : `Palier ${tier} complété ! Quelle réponse de l’autre vous a fait sourire en la découvrant ?`;
      }
      case 'FUN_QUESTION':
        return pickFromPool(
          [
            'Dilemme express : 48h sans téléphone avec un seul objet dans votre sac — vous embarquez quoi ?',
            'Quel plat ou dessert résume le mieux votre humeur du jour à tous les deux ?',
            'Si vous deviez inventer un rituel du dimanche matin rien qu’à vous, ça ressemblerait à quoi ?',
          ],
          seed,
        );
      case 'JOURNEY_REFLECT':
        if (diverged) {
          return `Sur votre dernier palier, vos réponses différaient autour de « ${diverged.promptText.slice(0, 65)} ». Curieux de savoir comment vous voyez ça !`;
        }
        if (aligned) {
          return `Vous étiez déjà bien alignés sur « ${aligned.promptText.slice(0, 65)} ». C’est quoi le déclic derrière ce point commun ?`;
        }
        return topic
          ? `Avec « ${topic} » déjà sur la table, comment vous imaginez la suite concrètement cette année ?`
          : 'Pas encore de palier complété : ça vous tente de tenter les 10 premières questions du Palier 1 ?';
      case 'GENTLE_NUDGE':
        if (input.context.completedTiersCount === 0) {
          return pickFromPool(
            [
              'Vous discutez déjà bien, mais le Palier 1 a dix questions qui risquent de vous surprendre encore plus !',
              'Petit clin d’œil : quand vous aurez deux minutes, le Palier 1 vous attend pour tester vos premiers points communs.',
            ],
            seed,
          );
        }
        if (diverged) {
          return `Au fait, sur « ${diverged.promptText.slice(0, 65)} », vos avis divergeaient au dernier palier : vous en dites quoi ici ?`;
        }
        return topic
          ? `Clin d’œil à votre dernier palier : sur « ${topic} », qu’est-ce que l’autre ne devinerait pas encore sur vous ?`
          : 'J’aime bien votre élan ! Qu’est-ce qui vous a le plus surpris chez l’autre jusqu’ici ?';
      case 'CUSTOM':
        return pickFromPool(
          [
            'Tout dépend de ce qui vous fait vibrer tous les deux — vous penchez plutôt spontané ou bien préparé ?',
            'Plutôt bonne piste ! Le plus simple pour trancher, c’est encore d’en tester une version mini cette semaine.',
          ],
          seed,
        );
      case 'ICEBREAKER':
      default:
        return topic
          ? `Piste express autour de « ${topic} » : chacun balance sa meilleure anecdote vraie sur le sujet !`
          : pickFromPool(
              [
                'Brise-glace rapide : c’est quoi le dernier fou rire ou la dernière belle surprise de votre semaine ?',
                'Quel endroit de votre ville mériterait une virée à deux un samedi après-midi ?',
              ],
              seed,
            );
    }
  })();

  return capAtSentenceBoundary(raw, maxChars);
}
