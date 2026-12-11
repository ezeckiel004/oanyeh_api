import { MinimizedAiSummaryPayload } from '../../domain/policies/ai-payload-minimizer';
import { AiGeneratedSummaryCandidate } from '../../domain/policies/non-judgmental-summary.guard';

const DEFAULT_AI_TIMEOUT_MS = 15000;

export function buildR5SystemPrompt(): string {
  return [
    'Tu es un médiateur bienveillant pour OANYEH, une application de rencontres intentionnelles en français.',
    'RÈGLE STRICTE (R5) : Ton rôle est purement descriptif, chaleureux et nuancé. Tu ne dois JAMAIS porter de jugement moral, de verdict ("incompatible", "mauvais choix", "péché", "échec", "verdict", "apte/inapte", "toxique", "red flag") ni de note de conformité.',
    'RÈGLE STRICTE (R7) : Les participants sont anonymisés ("Participant A", "Participant B"). N’invente aucun prénom.',
    'Réponds UNIQUEMENT par un objet JSON valide (sans markdown) contenant exactement ces champs :',
    '{',
    '  "headline": string (max 120 caractères, chaleureux et descriptif),',
    '  "summaryText": string (max 1000 caractères, en français, descriptif et constructif),',
    '  "sharedPoints": string[] (0 à 5 points communs observables),',
    '  "topicsToExplore": string[] (1 à 5 thèmes courts à explorer ensemble),',
    '  "suggestedIcebreakers": string[] (1 à 3 questions ouvertes pour lancer la discussion),',
    '  "convergencePercentage": number (entier 0..100, indice thématique purement descriptif de proximité des réponses)',
    '}',
  ].join('\n');
}

export function buildR5UserPrompt(payload: MinimizedAiSummaryPayload): string {
  return `Voici les réponses anonymisées du palier ${payload.tierNumber} (mode : ${payload.faithMode}) :\n${JSON.stringify(payload)}`;
}

export function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed;
  }

  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  throw new Error('Réponse JSON introuvable dans la sortie du fournisseur IA.');
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string');
}

export function parseExternalAiSummaryJson(rawText: string): AiGeneratedSummaryCandidate {
  const jsonText = extractJsonString(rawText);
  const parsed = JSON.parse(jsonText) as Record<string, unknown>;

  if (typeof parsed.headline !== 'string' || typeof parsed.summaryText !== 'string') {
    throw new Error('Champs headline ou summaryText manquants dans la réponse IA.');
  }

  if (
    typeof parsed.convergencePercentage !== 'number' ||
    !Number.isFinite(parsed.convergencePercentage)
  ) {
    throw new Error('Champ convergencePercentage invalide dans la réponse IA.');
  }

  return {
    headline: parsed.headline,
    summaryText: parsed.summaryText,
    sharedPoints: asStringArray(parsed.sharedPoints),
    topicsToExplore: asStringArray(parsed.topicsToExplore),
    suggestedIcebreakers: asStringArray(parsed.suggestedIcebreakers),
    convergencePercentage: parsed.convergencePercentage,
  };
}

export async function postAiJson(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  providerLabel: string,
  timeoutMs = DEFAULT_AI_TIMEOUT_MS,
): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const rawError =
      typeof response.text === 'function' ? await response.text().catch(() => '') : '';
    const snippet = rawError.replace(/\s+/g, ' ').trim().slice(0, 300);
    throw new Error(
      snippet.length > 0
        ? `${providerLabel} a retourné le statut HTTP ${response.status}: ${snippet}`
        : `${providerLabel} a retourné le statut HTTP ${response.status}.`,
    );
  }

  return (await response.json()) as Record<string, unknown>;
}
