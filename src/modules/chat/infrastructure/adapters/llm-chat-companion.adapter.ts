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

    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const retrySuffix =
          attempt === 0
            ? ''
            : '\nContrainte importante : reformule sans aucun mot de jugement et donne une réponse complète en 2 à 4 phrases.';
        const reply = await this.llmClient.generateText({
          systemPrompt: `${systemPrompt}${retrySuffix}`,
          userPrompt,
          temperature: 0.85,
          maxOutputTokens: 512,
          timeoutMs: 22000,
        });

        const cleaned = cleanModelReply(reply);
        if (isAcceptableReply(cleaned)) {
          this.logger?.log(
            {
              event: 'chat.ai_companion_generated',
              promptKind: input.promptKind,
              usedSummaries: input.context.bothConsentedToAi,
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

function cleanModelReply(rawReply: string): string {
  return rawReply.replace(/^["«]+|["»]+$/g, '').trim().slice(0, 600);
}

function isAcceptableReply(cleaned: string): boolean {
  if (cleaned.length < 10) {
    return false;
  }
  const lower = cleaned.toLowerCase();
  return !FORBIDDEN_VERDICT_TERMS.some((term) => lower.includes(term));
}

function toReadableSpeaker(role: 'PARTICIPANT_A' | 'PARTICIPANT_B' | 'AI_COMPANION'): string {
  switch (role) {
    case 'PARTICIPANT_A':
      return 'Membre A';
    case 'PARTICIPANT_B':
      return 'Membre B';
    case 'AI_COMPANION':
      return 'Oanyeh';
  }
}

function buildChatSystemPrompt(input: GenerateChatCompanionMessageInput): string {
  const modeLabel =
    input.context.mode === 'DATING' ? 'rencontre sérieuse' : 'amitié durable';
  return [
    'Tu es Oanyeh, le compagnon IA réfléchi, fin observateur, complice et chaleureux présent dans la discussion d’un duo sur OANYEH.',
    `Contexte : relation de type ${modeLabel}. Progression actuelle : ${input.context.completedTiersCount}/${input.context.totalTiers} paliers complétés.`,
    'MÉTHODE DE RÉFLEXION (silencieuse avant de répondre) :',
    '1. Analyse le dernier message humain et le fil récent : quel est le sujet réel, le ton (humour, doute, émotion, projet, question précise) et l’intention ?',
    '2. Si des résumés de paliers complétés sont fournis, relie subtilement ta réponse à un repère pertinent ; sinon, appuie-toi à 100 % sur la conversation réelle en cours.',
    '3. Vérifie que ta réponse n’a rien de générique ni de répétitif par rapport à `previousAiMessages`.',
    'RÈGLES STRICTES :',
    '- Réponds uniquement avec le message final en français naturel, vivant et personnalisé (2 à 4 phrases maximum, 500 caractères max).',
    '- Ne donne jamais de réponse passe-partout : mentionne un élément concret de ce qui vient d’être dit.',
    '- Ne répète aucune formule, blague ou question déjà présente dans `previousAiMessages`.',
    '- R1 : Ne révèle jamais ni n’invente aucune réponse d’un palier non encore complété.',
    '- R5 : Zéro jugement moral, zéro verdict, zéro note ou score de compatibilité.',
    '- R7 : Utilise le vouvoiement collectif (« vous deux ») sans jamais inventer de prénoms ni citer de données personnelles (email, téléphone, ville exacte).',
    '- Évite tout jargon technique et toute phrase du type « mentionnez @Oanyeh ».',
  ].join('\n');
}

function buildChatUserPrompt(input: GenerateChatCompanionMessageInput): string {
  const instruction = (() => {
    switch (input.promptKind) {
      case 'WELCOME':
        return 'Souhaite la bienvenue au duo dans cette discussion et invite-les avec légèreté à se dire bonjour ou lancer le Palier 1.';
      case 'TIER_SUMMARY':
        return `Ils viennent de révéler le palier ${input.focusTierNumber ?? input.context.completedTiersCount}. Réagis avec finesse sur leurs découvertes et propose une piste de discussion précise.`;
      case 'ICEBREAKER':
        return 'Propose une piste de discussion originale et ciblée en tenant compte de leurs échanges récents ou de leur parcours.';
      case 'FUN_QUESTION':
        return 'Pose une question drôle, décalée ou un scénario amusant cohérent avec l’ambiance de leurs messages récents.';
      case 'JOURNEY_REFLECT':
        return 'Rebondis sur un thème de leurs paliers complétés (ou de leur échange actuel) pour relancer une discussion approfondie.';
      case 'GENTLE_NUDGE':
        return 'Participe activement et naturellement à la discussion en cours : rebondis précisément sur `latestHumanMessage` et le contexte récent, apporte une remarque complice ou un éclairage utile, puis pose une petite question ouverte naturelle pour nourrir leur échange.';
      case 'CUSTOM':
        return `On s’adresse directement à toi (« ${(input.userPrompt ?? '').slice(0, 350)} »). Prends le temps d’analyser la demande avec le contexte de la discussion, puis réponds de façon directe, pertinente, chaleureuse et nuancée.`;
    }
  })();

  const recentSample = input.context.recentMessages.slice(-15);
  const recentMessages = recentSample.map((m) => ({
    speaker: toReadableSpeaker(m.senderRole),
    text: m.body.slice(0, 320),
  }));

  let latestHumanMessage: { speaker: string; text: string } | null = null;
  for (let i = recentSample.length - 1; i >= 0; i -= 1) {
    const candidate = recentSample[i];
    if (candidate.senderRole !== 'AI_COMPANION') {
      latestHumanMessage = {
        speaker: toReadableSpeaker(candidate.senderRole),
        text: candidate.body.slice(0, 350),
      };
      break;
    }
  }

  const previousAiMessages = recentSample
    .filter((m) => m.senderRole === 'AI_COMPANION')
    .slice(-5)
    .map((m) => m.body.slice(0, 260));

  return JSON.stringify({
    instruction,
    completedTiersCount: input.context.completedTiersCount,
    totalTiers: input.context.totalTiers,
    completedSummaries: input.context.bothConsentedToAi ? input.context.completedSummaries : [],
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
  const summaries = input.context.bothConsentedToAi ? input.context.completedSummaries : [];
  const latestSummary = summaries[summaries.length - 1];
  const topic =
    latestSummary?.topicsToExplore?.[0] ?? latestSummary?.sharedPoints?.[0] ?? null;
  const seed = input.context.totalMessagesCount + input.context.completedTiersCount;

  switch (input.promptKind) {
    case 'WELCOME':
      return 'Bienvenue dans votre espace à deux ! Je suis Oanyeh : n’hésitez pas à briser la glace ici ou à lancer le Palier 1 ensemble quand vous êtes prêts.';
    case 'TIER_SUMMARY': {
      const tier = input.focusTierNumber ?? input.context.completedTiersCount;
      return topic
        ? `Bravo pour le Palier ${tier} ! Ce que vous venez de découvrir autour de « ${topic} » mérite bien un petit débrief ici : qu’est-ce qui vous a le plus surpris ?`
        : `Bravo pour le Palier ${tier} complété ensemble ! Quelle réponse de l’autre vous a fait sourire ou réfléchir ?`;
    }
    case 'FUN_QUESTION':
      return pickFromPool(
        [
          'Petite question décalée pour vous deux : si vous deviez partir 48 heures sans téléphone avec un seul objet chacun dans votre sac, vous prendriez quoi ?',
          'Question spontanée : quel plat ou dessert décrit le mieux votre humeur du jour tous les deux ?',
          'Si vous deviez inventer un rituel du dimanche matin rien qu’à vous deux, ça ressemblerait à quoi ?',
        ],
        seed,
      );
    case 'JOURNEY_REFLECT':
      return topic
        ? `En repensant à votre parcours (${input.context.completedTiersCount}/${input.context.totalTiers} paliers), vous avez déjà de beaux repères autour de « ${topic} ». Comment voyez-vous ça concrètement cette année ?`
        : 'Vous avancez pas à pas dans votre parcours : quel moment ou point commun vous a le plus marqués jusqu’ici ?';
    case 'GENTLE_NUDGE':
      return pickFromPool(
        [
          'Votre échange prend une belle tournure ! D’ailleurs, sur ce point précis que vous venez d’aborder, qu’est-ce qui compte le plus pour chacun de vous deux ?',
          'J’adore la dynamique entre vous deux ici : si vous deviez transformer cette idée en projet concret dès cette semaine, par quoi commenceriez-vous ?',
          'Belle piste de discussion ! Qu’est-ce que l’autre ne devinerait pas tout de suite à votre sujet sur ce thème ?',
        ],
        seed,
      );
    case 'CUSTOM':
      return pickFromPool(
        [
          'Bonne question ! Pour creuser le sujet ensemble : quelle petite habitude ou expérience simple vous ferait vraiment plaisir à partager cette semaine ?',
          'Je prends un moment pour rebondir avec vous : qu’est-ce qui vous met tout de suite en confiance quand vous discutez de ça tous les deux ?',
        ],
        seed,
      );
    case 'ICEBREAKER':
    default:
      return topic
        ? `Idée de sujet Oanyeh : partez de « ${topic} » et racontez chacun une anecdote vraie (même un peu drôle) liée à ce thème !`
        : pickFromPool(
            [
              'Idée brise-glace : quel est le dernier fou rire ou la dernière belle surprise qui vous a donné le sourire cette semaine ?',
              'Petite piste de discussion : quel endroit aimeriez-vous faire découvrir à l’autre lors d’une journée idéale ?',
            ],
            seed,
          );
  }
}
