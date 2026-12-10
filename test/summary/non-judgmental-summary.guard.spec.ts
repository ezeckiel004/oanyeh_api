import {
  AiGeneratedSummaryCandidate,
  NonJudgmentalSummaryGuard,
} from '../../src/modules/summary/domain/policies/non-judgmental-summary.guard';

function buildSafeCandidate(
  overrides: Partial<AiGeneratedSummaryCandidate> = {},
): AiGeneratedSummaryCandidate {
  return {
    headline: 'Beaucoup de repères partagés',
    summaryText:
      'Vous accordez tous deux une grande importance à l’écoute et à la bienveillance dans vos échanges.',
    sharedPoints: ['Dialogue régulier', 'Attention mutuelle'],
    topicsToExplore: ['Projets d’avenir', 'Vie quotidienne'],
    suggestedIcebreakers: ['Qu’est-ce qui vous ressource le plus dans votre quotidien ?'],
    convergencePercentage: 78,
    ...overrides,
  };
}

describe('NonJudgmentalSummaryGuard (R5 & D3)', () => {
  it('accepts a descriptive, non-judgmental French summary and clamps convergencePercentage', () => {
    const result = NonJudgmentalSummaryGuard.inspect(
      buildSafeCandidate({
        convergencePercentage: 82.6,
        sharedPoints: ['  Dialogue régulier ', 'Dialogue régulier', '', 'Valeurs communes'],
        topicsToExplore: ['Famille', 'Finances'],
        suggestedIcebreakers: [
          'Quelle est votre priorité cette année ?',
          'Comment envisagez-vous les temps de partage ?',
          'Quel souvenir vous tient à cœur ?',
          'Quatrième amorce ignorée',
        ],
      }),
    );

    expect(result.isSafe).toBe(true);
    if (result.isSafe) {
      expect(result.content.convergencePercentage).toBe(83);
      expect(result.content.sharedPoints).toEqual(['Dialogue régulier', 'Valeurs communes']);
      expect(result.content.suggestedIcebreakers).toHaveLength(3);
    }
  });

  it('clamps convergencePercentage bounds to [0..100]', () => {
    const low = NonJudgmentalSummaryGuard.inspect(
      buildSafeCandidate({ convergencePercentage: -15 }),
    );
    const high = NonJudgmentalSummaryGuard.inspect(
      buildSafeCandidate({ convergencePercentage: 140 }),
    );

    expect(low.isSafe).toBe(true);
    expect(high.isSafe).toBe(true);
    if (low.isSafe && high.isSafe) {
      expect(low.content.convergencePercentage).toBe(0);
      expect(high.content.convergencePercentage).toBe(100);
    }
  });

  it.each([
    ['incompatible', { headline: 'Duo incompatible' }],
    ['incompatibilité', { summaryText: 'Votre incompatibilité est totale.' }],
    ['péché', { summaryText: 'Cette réponse relève du péché.' }],
    ['peche (sans accent)', { summaryText: 'Un peche grave dans vos choix.' }],
    ['mauvais choix', { summaryText: 'Vous avez fait un mauvais choix.' }],
    ['note de conformité', { headline: 'Note de conformite : 4/10' }],
    ['échec', { sharedPoints: ['Échec sur ce thème'] }],
    ['verdict', { summaryText: 'Voici notre verdict final.' }],
    ['toxique', { topicsToExplore: ['Comportement toxique'] }],
    ['red flag', { summaryText: 'Attention, red flag détecté.' }],
    ['inapte', { suggestedIcebreakers: ['Pourquoi êtes-vous inapte ?'] }],
    ['non conforme', { summaryText: 'Réponse non-conforme aux attentes.' }],
    ['à fuir', { headline: 'Relation à fuir' }],
  ])('rejects forbidden judgmental term: %s', (_label, override) => {
    const result = NonJudgmentalSummaryGuard.inspect(buildSafeCandidate(override));

    expect(result.isSafe).toBe(false);
    if (!result.isSafe) {
      expect(result.violatedTerm).toBeDefined();
      expect(result.reason).toContain('interdit');
    }
  });

  it('rejects empty headline or summaryText', () => {
    expect(NonJudgmentalSummaryGuard.inspect(buildSafeCandidate({ headline: '   ' })).isSafe).toBe(
      false,
    );
    expect(NonJudgmentalSummaryGuard.inspect(buildSafeCandidate({ summaryText: '' })).isSafe).toBe(
      false,
    );
  });

  it('rejects missing or non-finite convergencePercentage (D3)', () => {
    expect(
      NonJudgmentalSummaryGuard.inspect(buildSafeCandidate({ convergencePercentage: Number.NaN }))
        .isSafe,
    ).toBe(false);
    expect(
      NonJudgmentalSummaryGuard.inspect(
        buildSafeCandidate({ convergencePercentage: null as unknown as number }),
      ).isSafe,
    ).toBe(false);
  });

  it('rejects empty suggestedIcebreakers', () => {
    const result = NonJudgmentalSummaryGuard.inspect(
      buildSafeCandidate({ suggestedIcebreakers: ['   ', ''] }),
    );
    expect(result.isSafe).toBe(false);
  });

  it('ignores non-string items and handles nullish arrays gracefully', () => {
    const result = NonJudgmentalSummaryGuard.inspect(
      buildSafeCandidate({
        sharedPoints: [123 as unknown as string, 'Point valide'],
        topicsToExplore: undefined as unknown as string[],
        suggestedIcebreakers: ['Une question ouverte ?'],
      }),
    );

    expect(result.isSafe).toBe(true);
    if (result.isSafe) {
      expect(result.content.sharedPoints).toEqual(['Point valide']);
      expect(result.content.topicsToExplore).toEqual([]);
    }
  });
});
