import {
  ConvergencePercentage,
  MAX_HEADLINE_LENGTH,
  MAX_SHARED_POINTS,
  MAX_SUGGESTED_ICEBREAKERS,
  MAX_SUMMARY_TEXT_LENGTH,
  MAX_TOPICS_TO_EXPLORE,
} from '../value-objects/summary-values.vo';

export interface AiGeneratedSummaryCandidate {
  headline: string;
  summaryText: string;
  sharedPoints: string[];
  topicsToExplore: string[];
  suggestedIcebreakers: string[];
  convergencePercentage: number;
}

export type SummaryGuardResult =
  | {
      isSafe: true;
      content: AiGeneratedSummaryCandidate;
    }
  | {
      isSafe: false;
      reason: string;
      violatedTerm?: string;
    };

interface ForbiddenRule {
  label: string;
  pattern: RegExp;
}

const FORBIDDEN_JUDGMENT_RULES: readonly ForbiddenRule[] = [
  { label: 'incompatible', pattern: /\bincompatib(?:le|les|ilite|ilites)\b/ },
  { label: 'mauvais choix', pattern: /\bmauvais\s+choix\b/ },
  { label: 'mauvaise personne', pattern: /\bmauvaise\s+personne\b/ },
  { label: 'bonne personne', pattern: /\bbonne\s+personne\b/ },
  { label: 'mauvais partenaire', pattern: /\bmauvais(?:e)?\s+partenaire\b/ },
  { label: 'bon partenaire', pattern: /\bbon(?:ne)?\s+partenaire\b/ },
  { label: 'note de conformité', pattern: /\bnote\s+de\s+conformite\b/ },
  { label: 'score de conformité', pattern: /\bscore\s+de\s+conformite\b/ },
  { label: 'note morale', pattern: /\bnote\s+morale\b/ },
  { label: 'score moral', pattern: /\bscore\s+moral\b/ },
  { label: 'non conforme', pattern: /\bnon[\s-]+conforme\b/ },
  { label: 'péché', pattern: /\bpeche(?:s)?\b/ },
  { label: 'faute morale', pattern: /\bfaute\s+morale\b/ },
  { label: 'immoral', pattern: /\bimmoral(?:e|es|aux)?\b/ },
  { label: 'condamnable', pattern: /\bcondamnable(?:s)?\b/ },
  { label: 'indigne', pattern: /\bindigne(?:s)?\b/ },
  { label: 'coupable', pattern: /\bcoupable(?:s)?\b/ },
  { label: 'honteux', pattern: /\bhonteux|honteuse(?:s)?\b/ },
  { label: 'échec', pattern: /\bechec(?:s)?\b/ },
  { label: 'verdict', pattern: /\bverdict(?:s)?\b/ },
  { label: 'inapte', pattern: /\binapte(?:s)?\b/ },
  { label: 'apte', pattern: /\bapte(?:s)?\b/ },
  { label: 'rejeté', pattern: /\brejet(?:e|ee|es|ees|er)?\b/ },
  { label: 'disqualifié', pattern: /\bdisqualifi(?:e|ee|es|ees|er)\b/ },
  { label: 'éliminé', pattern: /\belimin(?:e|ee|es|ees|er)\b/ },
  { label: 'toxique', pattern: /\btoxique(?:s)?\b/ },
  { label: 'red flag', pattern: /\bred\s*flag(?:s)?\b/ },
  { label: 'drapeau rouge', pattern: /\bdrapeau(?:x)?\s+rouge(?:s)?\b/ },
  { label: 'anormal', pattern: /\banormal(?:e|es|aux)?\b/ },
  { label: 'déviant', pattern: /\bdeviant(?:e|es|s)?\b/ },
  { label: 'à fuir', pattern: /\ba\s+fuir\b/ },
  { label: 'fuyez', pattern: /\bfuyez\b/ },
  { label: 'déconseillé', pattern: /\bdeconseill(?:e|ee|es|ees)\b/ },
];

function normalizeForLexiconCheck(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function sanitizeStringArray(values: readonly string[], maxItems: number): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of values) {
    if (typeof item !== 'string') {
      continue;
    }
    const trimmed = item.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const dedupeKey = trimmed.toLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    cleaned.push(trimmed);
    if (cleaned.length >= maxItems) {
      break;
    }
  }

  return cleaned;
}

/**
 * R5 & D3: Rejects any moral verdict, compliance score, or normative judgment
 * while ensuring convergencePercentage is systematically present in [0..100].
 */
export class NonJudgmentalSummaryGuard {
  static inspect(candidate: AiGeneratedSummaryCandidate): SummaryGuardResult {
    if (
      typeof candidate.headline !== 'string' ||
      candidate.headline.trim().length === 0 ||
      typeof candidate.summaryText !== 'string' ||
      candidate.summaryText.trim().length === 0
    ) {
      return {
        isSafe: false,
        reason: 'Le résumé généré doit contenir un titre et un texte descriptif non vides.',
      };
    }

    if (
      typeof candidate.convergencePercentage !== 'number' ||
      !Number.isFinite(candidate.convergencePercentage)
    ) {
      return {
        isSafe: false,
        reason: 'L’indice thématique convergencePercentage doit être un entier entre 0 et 100.',
      };
    }

    const headline = candidate.headline.trim().slice(0, MAX_HEADLINE_LENGTH);
    const summaryText = candidate.summaryText.trim().slice(0, MAX_SUMMARY_TEXT_LENGTH);
    const sharedPoints = sanitizeStringArray(candidate.sharedPoints ?? [], MAX_SHARED_POINTS);
    const topicsToExplore = sanitizeStringArray(
      candidate.topicsToExplore ?? [],
      MAX_TOPICS_TO_EXPLORE,
    );
    const suggestedIcebreakers = sanitizeStringArray(
      candidate.suggestedIcebreakers ?? [],
      MAX_SUGGESTED_ICEBREAKERS,
    );

    if (suggestedIcebreakers.length === 0) {
      return {
        isSafe: false,
        reason: 'Le résumé généré doit inclure au moins une amorce de conversation.',
      };
    }

    const textsToInspect = [
      headline,
      summaryText,
      ...sharedPoints,
      ...topicsToExplore,
      ...suggestedIcebreakers,
    ];

    for (const rawText of textsToInspect) {
      const normalized = normalizeForLexiconCheck(rawText);
      for (const rule of FORBIDDEN_JUDGMENT_RULES) {
        if (rule.pattern.test(normalized)) {
          return {
            isSafe: false,
            reason: `Terme moralisateur ou normatif interdit détecté (« ${rule.label} »).`,
            violatedTerm: rule.label,
          };
        }
      }
    }

    const convergencePercentage = ConvergencePercentage.create(
      candidate.convergencePercentage,
    ).value;

    return {
      isSafe: true,
      content: {
        headline,
        summaryText,
        sharedPoints,
        topicsToExplore,
        suggestedIcebreakers,
        convergencePercentage,
      },
    };
  }
}
