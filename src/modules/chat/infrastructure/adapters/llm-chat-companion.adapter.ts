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
    if (!input.context.bothConsentedToAi || !this.llmClient.isConfigured) {
      this.logger?.warn(
        {
          event: 'chat.ai_companion_fallback',
          reason: 'consent_or_unconfigured',
          promptKind: input.promptKind,
          bothConsentedToAi: input.context.bothConsentedToAi,
          isConfigured: this.llmClient.isConfigured,
        },
        LlmChatCompanionAdapter.name,
      );
      return buildHeuristicReply(input);
    }

    try {
      const reply = await this.llmClient.generateText({
        systemPrompt: buildChatSystemPrompt(input),
        userPrompt: buildChatUserPrompt(input),
        temperature: 0.78,
        maxOutputTokens: 320,
        timeoutMs: 18000,
      });

      const cleaned = reply.replace(/^["«]+|["»]+$/g, '').trim().slice(0, 600);
      if (cleaned.length < 10) {
        this.logger?.warn(
          {
            event: 'chat.ai_companion_fallback',
            reason: 'short_or_filtered',
            promptKind: input.promptKind,
          },
          LlmChatCompanionAdapter.name,
        );
        return buildHeuristicReply(input);
      }

      const lower = cleaned.toLowerCase();
      if (FORBIDDEN_VERDICT_TERMS.some((term) => lower.includes(term))) {
        this.logger?.warn(
          {
            event: 'chat.ai_companion_fallback',
            reason: 'short_or_filtered',
            promptKind: input.promptKind,
          },
          LlmChatCompanionAdapter.name,
        );
        return buildHeuristicReply(input);
      }

      return cleaned;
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

function buildChatSystemPrompt(input: GenerateChatCompanionMessageInput): string {
  const modeLabel =
    input.context.mode === 'DATING' ? 'rencontre sérieuse' : 'amitié durable';
  return [
    'Tu es Oanyeh, le compagnon IA bienveillant, complice et parfois plein d’humour dans la messagerie d’un duo sur OANYEH.',
    `Contexte : relation de type ${modeLabel}. Progression actuelle : ${input.context.completedTiersCount}/${input.context.totalTiers} paliers complétés.`,
    'RÈGLES STRICTES :',
    '- Réponds en français naturel, chaleureux, concis (2 à 3 phrases maximum, moins de 420 caractères).',
    '- Appuie-toi subtilement sur les messages récents ET sur les résumés des paliers déjà complétés.',
    '- R1 : Ne révèle jamais ni n’invente aucune réponse d’un palier non encore complété.',
    '- R5 : Zéro jugement moral, zéro verdict, zéro note de compatibilité.',
    '- R7 : Utilise le vouvoiement collectif (« vous deux ») sans inventer de prénoms ni citer de PII.',
    '- Évite le jargon technique et les longs discours.',
  ].join('\n');
}

function buildChatUserPrompt(input: GenerateChatCompanionMessageInput): string {
  const instruction = (() => {
    switch (input.promptKind) {
      case 'WELCOME':
        return 'Souhaite la bienvenue au duo dans cette discussion et invite-les avec humour/légèreté à se dire bonjour ou lancer le Palier 1.';
      case 'TIER_SUMMARY':
        return `Ils viennent de révéler le palier ${input.focusTierNumber ?? input.context.completedTiersCount}. Réagis brièvement avec complicité sur leurs découvertes et propose une petite piste de discussion.`;
      case 'ICEBREAKER':
        return 'Propose une piste de discussion originale et naturelle basée sur leurs échanges ou leur parcours.';
      case 'FUN_QUESTION':
        return 'Pose une question drôle, décalée ou scénario amusant pour faire sourire le duo tout de suite.';
      case 'JOURNEY_REFLECT':
        return 'Rebondis sur un point commun ou thème à explorer issu de leurs paliers complétés pour relancer la conversation.';
      case 'GENTLE_NUDGE':
        return 'Glisse une remarque courte, légère et complice pour enrichir leur discussion sans interrompre leur élan.';
      case 'CUSTOM':
        return `Un membre du duo t’interpelle directement : "${(input.userPrompt ?? '').slice(0, 350)}". Réponds directement de façon utile, drôle et chaleureuse.`;
    }
  })();

  return JSON.stringify({
    instruction,
    completedSummaries: input.context.completedSummaries,
    recentMessages: input.context.recentMessages.slice(-10).map((m) => ({
      role: m.senderRole,
      text: m.body.slice(0, 260),
    })),
  });
}

function buildHeuristicReply(input: GenerateChatCompanionMessageInput): string {
  const latestSummary =
    input.context.completedSummaries[input.context.completedSummaries.length - 1];
  const topic =
    latestSummary?.topicsToExplore?.[0] ?? latestSummary?.sharedPoints?.[0] ?? null;

  switch (input.promptKind) {
    case 'WELCOME':
      return 'Bienvenue dans votre espace à deux ! Je suis Oanyeh : n’hésitez pas à briser la glace ici ou à lancer le Palier 1 ensemble quand vous êtes prêts. Mentionnez @Oanyeh si vous voulez un coup de pouce !';
    case 'TIER_SUMMARY': {
      const tier = input.focusTierNumber ?? input.context.completedTiersCount;
      return topic
        ? `Bravo pour le Palier ${tier} ! Ce que vous venez de découvrir autour de « ${topic} » mérite bien un petit débrief ici : qu’est-ce qui vous a le plus surpris ?`
        : `Bravo pour le Palier ${tier} complété ensemble ! Quelle réponse de l’autre vous a fait sourire ou réfléchir ?`;
    }
    case 'FUN_QUESTION':
      return 'Petite question Oanyeh pour détendre l’atmosphère : si vous deviez monter une entreprise absurde mais rentable tous les deux demain matin, vous vendriez quoi ?';
    case 'JOURNEY_REFLECT':
      return topic
        ? `En repensant à votre parcours (${input.context.completedTiersCount}/${input.context.totalTiers} paliers), vous avez déjà de beaux repères autour de « ${topic} ». Comment voyez-vous ça concrètement cette année ?`
        : 'Vous avancez pas à pas dans votre parcours : quel moment ou point commun vous a le plus marqués jusqu’ici ?';
    case 'GENTLE_NUDGE':
      return 'Votre échange est super vivant ! Si vous voulez creuser un nouveau sujet ou lancer un mini-défi drôle, je suis dans un coin : mentionnez @Oanyeh quand vous voulez.';
    case 'CUSTOM':
      return 'Présent ! Pour nourrir votre discussion du moment : quelle est la petite chose toute simple qui rendrait votre semaine vraiment mémorable à deux ?';
    case 'ICEBREAKER':
    default:
      return topic
        ? `Idée de sujet Oanyeh : partez de « ${topic} » et racontez chacun une anecdote vraie (même un peu drôle) liée à ce thème !`
        : 'Idée brise-glace Oanyeh : quel est le dernier fou rire ou la dernière belle surprise qui vous a donné le sourire cette semaine ?';
  }
}
