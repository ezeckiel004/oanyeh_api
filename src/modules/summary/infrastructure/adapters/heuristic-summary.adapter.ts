import { QuestionCategory, SummarySource } from '../../domain/entities/summary-types';
import {
  MinimizedAiSummaryPayload,
  MinimizedQuestionPair,
} from '../../domain/policies/ai-payload-minimizer';
import { AiGeneratedSummaryCandidate } from '../../domain/policies/non-judgmental-summary.guard';
import { IAiSummaryPort } from '../../domain/ports/ai-summary.port';
import {
  MAX_HEADLINE_LENGTH,
  MAX_SHARED_POINTS,
  MAX_SUGGESTED_ICEBREAKERS,
  MAX_SUMMARY_TEXT_LENGTH,
  MAX_TOPICS_TO_EXPLORE,
} from '../../domain/value-objects/summary-values.vo';

const CATEGORY_LABELS: Record<QuestionCategory, string> = {
  DAILY_LIFE: 'Vie quotidienne',
  VALUES: 'Valeurs personnelles',
  COMMUNICATION: 'Communication',
  RELATIONSHIP_VISION: 'Vision de la relation',
  FAITH_AND_MEANING: 'Sens et spiritualité',
  FUTURE_PLANS: 'Projets d’avenir',
  HUMOR_AND_FUN: 'Humour et légèreté',
  SCENARIOS_AND_DILEMMAS: 'Scénarios et dilemmes',
};

const FRENCH_STOPWORDS = new Set([
  'alors',
  'avec',
  'avoir',
  'bien',
  'ceci',
  'cela',
  'cette',
  'ceux',
  'comme',
  'dans',
  'des',
  'elle',
  'elles',
  'entre',
  'etre',
  'faire',
  'leur',
  'leurs',
  'mais',
  'meme',
  'mon',
  'nous',
  'pas',
  'plus',
  'pour',
  'quand',
  'que',
  'quel',
  'quelle',
  'quelles',
  'quels',
  'qui',
  'quoi',
  'sans',
  'ses',
  'sont',
  'sur',
  'tout',
  'tous',
  'toute',
  'toutes',
  'tres',
  'une',
  'vous',
]);

function tokenizeFrench(text: string | null): Set<string> {
  if (!text) {
    return new Set();
  }
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');

  const tokens = new Set<string>();
  for (const part of normalized.split(/\s+/)) {
    if (part.length >= 3 && !FRENCH_STOPWORDS.has(part)) {
      tokens.add(part);
    }
  }
  return tokens;
}

function computeTextOverlap(textA: string | null, textB: string | null): number {
  const tokensA = tokenizeFrench(textA);
  const tokensB = tokenizeFrench(textB);
  if (tokensA.size === 0 || tokensB.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) {
      intersection += 1;
    }
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function computeItemScore(item: MinimizedQuestionPair): {
  score: number;
  optionMatched: boolean;
} {
  const optA = item.participantA.selectedOptionKey;
  const optB = item.participantB.selectedOptionKey;
  const textA = item.participantA.textResponse;
  const textB = item.participantB.textResponse;
  const textSimilarity = computeTextOverlap(textA, textB);

  if (optA && optB) {
    const optionMatched = optA === optB;
    const optionScore = optionMatched ? 1.0 : 0.3;
    if (textA && textB) {
      return {
        score: optionScore * 0.75 + (0.25 + 0.75 * textSimilarity) * 0.25,
        optionMatched,
      };
    }
    return { score: optionScore, optionMatched };
  }

  if (textA && textB) {
    return {
      score: 0.35 + 0.65 * textSimilarity,
      optionMatched: false,
    };
  }

  return { score: 0.4, optionMatched: false };
}

function pickHeadline(convergencePercentage: number): string {
  if (convergencePercentage >= 75) {
    return 'Beaucoup de repères partagés';
  }
  if (convergencePercentage >= 50) {
    return 'Des points d’ancrage communs';
  }
  if (convergencePercentage >= 25) {
    return 'Des sensibilités complémentaires';
  }
  return 'Deux regards singuliers à découvrir';
}

/**
 * Local deterministic French summary adapter (active by default and used as R5/consent fallback).
 * Purely descriptive: never emits moral judgments, verdicts, or compliance scores.
 */
export class HeuristicSummaryAdapter implements IAiSummaryPort {
  readonly source: SummarySource = 'HEURISTIC_FALLBACK';

  async generateSummary(payload: MinimizedAiSummaryPayload): Promise<AiGeneratedSummaryCandidate> {
    if (payload.items.length === 0) {
      return {
        headline: 'Un palier complété à deux',
        summaryText: `Vous avez tous deux pris le temps de répondre au palier ${payload.tierNumber}. Prenez un moment pour échanger sur ce qui vous a semblé le plus parlant.`,
        sharedPoints: ['Engagement mutuel sur l’ensemble des questions du palier'],
        topicsToExplore: ['Communication', 'Vision de la relation'],
        suggestedIcebreakers: [
          'Quelle question de ce palier vous a le plus surpris ou fait réfléchir ?',
        ],
        convergencePercentage: 50,
      };
    }

    let totalScore = 0;
    let exactOptionMatches = 0;
    const sharedPoints: string[] = [];
    const explorationSet = new Set<string>();
    const allCategoriesSet = new Set<string>();

    for (const item of payload.items) {
      const categoryLabel = CATEGORY_LABELS[item.category];
      allCategoriesSet.add(categoryLabel);

      const { score, optionMatched } = computeItemScore(item);
      totalScore += score;

      if (optionMatched) {
        exactOptionMatches += 1;
        const sharedLabel = item.participantA.selectedOptionLabel;
        const point = sharedLabel
          ? `${categoryLabel} : un choix partagé autour de « ${sharedLabel} »`
          : `Convergence thématique sur ${categoryLabel.toLowerCase()}`;
        if (sharedPoints.length < MAX_SHARED_POINTS && !sharedPoints.includes(point)) {
          sharedPoints.push(point);
        }
      } else {
        explorationSet.add(categoryLabel);
      }
    }

    const convergencePercentage = Math.max(
      0,
      Math.min(100, Math.round((totalScore / payload.items.length) * 100)),
    );

    if (sharedPoints.length === 0) {
      const firstTopic = Array.from(allCategoriesSet)[0] ?? 'vos priorités';
      sharedPoints.push(
        `Une même attention portée aux échanges autour de ${firstTopic.toLowerCase()}`,
      );
    }

    const topicsToExplore = Array.from(
      explorationSet.size > 0 ? explorationSet : allCategoriesSet,
    ).slice(0, MAX_TOPICS_TO_EXPLORE);

    const icebreakers: string[] = [];
    for (const topic of topicsToExplore.slice(0, 2)) {
      icebreakers.push(
        `Comment chacun de vous deux envisage-t-il concrètement le thème « ${topic} » au quotidien ?`,
      );
    }
    if (icebreakers.length < MAX_SUGGESTED_ICEBREAKERS) {
      icebreakers.push(
        `Parmi vos réponses du palier ${payload.tierNumber}, laquelle aimeriez-vous approfondir ensemble ?`,
      );
    }

    const headline = pickHeadline(convergencePercentage).slice(0, MAX_HEADLINE_LENGTH);
    const categoriesSummary = Array.from(allCategoriesSet).slice(0, 3).join(', ');
    const matchPhrase =
      exactOptionMatches > 0
        ? `Vous avez exprimé ${exactOptionMatches} choix directement convergents sur ${payload.items.length} questions, notamment autour de : ${categoriesSummary}.`
        : `Vos réponses sur ce palier (${categoriesSummary}) révèlent des nuances personnelles complémentaires qui ouvrent de belles pistes de dialogue.`;

    const summaryText =
      `Sur ce palier ${payload.tierNumber}, votre indice thématique de points communs s’établit à ${convergencePercentage} %. ${matchPhrase}`.slice(
        0,
        MAX_SUMMARY_TEXT_LENGTH,
      );

    return {
      headline,
      summaryText,
      sharedPoints: sharedPoints.slice(0, MAX_SHARED_POINTS),
      topicsToExplore,
      suggestedIcebreakers: icebreakers.slice(0, MAX_SUGGESTED_ICEBREAKERS),
      convergencePercentage,
    };
  }
}
