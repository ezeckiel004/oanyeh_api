import { MinimizedAiSummaryPayload } from '../../src/modules/summary/domain/policies/ai-payload-minimizer';
import { NonJudgmentalSummaryGuard } from '../../src/modules/summary/domain/policies/non-judgmental-summary.guard';
import { HeuristicSummaryAdapter } from '../../src/modules/summary/infrastructure/adapters/heuristic-summary.adapter';

describe('HeuristicSummaryAdapter', () => {
  const adapter = new HeuristicSummaryAdapter();

  it('produces high convergence and passes R5 guard when participants share options and themes', async () => {
    const payload: MinimizedAiSummaryPayload = {
      tierNumber: 1,
      faithMode: 'WITHOUT_FAITH',
      language: 'fr',
      items: [
        {
          orderIndex: 1,
          category: 'VALUES',
          promptText: 'Quelle valeur prime ?',
          participantA: {
            participantLabel: 'Participant A',
            selectedOptionKey: 'OPT_1',
            selectedOptionLabel: 'Bienveillance et écoute',
            textResponse: 'J’apprécie le dialogue sincère en famille.',
          },
          participantB: {
            participantLabel: 'Participant B',
            selectedOptionKey: 'OPT_1',
            selectedOptionLabel: 'Bienveillance et écoute',
            textResponse: 'Le dialogue sincère et la famille comptent énormément.',
          },
        },
        {
          orderIndex: 2,
          category: 'COMMUNICATION',
          promptText: 'Rythme des échanges ?',
          participantA: {
            participantLabel: 'Participant A',
            selectedOptionKey: 'OPT_2',
            selectedOptionLabel: 'Régulier et posé',
            textResponse: null,
          },
          participantB: {
            participantLabel: 'Participant B',
            selectedOptionKey: 'OPT_2',
            selectedOptionLabel: 'Régulier et posé',
            textResponse: null,
          },
        },
      ],
    };

    const result = await adapter.generateSummary(payload);
    expect(adapter.source).toBe('HEURISTIC_FALLBACK');
    expect(result.convergencePercentage).toBeGreaterThanOrEqual(75);
    expect(result.convergencePercentage).toBeLessThanOrEqual(100);
    expect(result.sharedPoints.length).toBeGreaterThan(0);
    expect(result.topicsToExplore.length).toBeGreaterThan(0);
    expect(result.suggestedIcebreakers.length).toBeGreaterThanOrEqual(1);
    expect(NonJudgmentalSummaryGuard.inspect(result).isSafe).toBe(true);
  });

  it('produces complementary descriptive summary when options differ and handles open text', async () => {
    const payload: MinimizedAiSummaryPayload = {
      tierNumber: 3,
      faithMode: 'WITH_FAITH',
      language: 'fr',
      items: [
        {
          orderIndex: 1,
          category: 'FAITH_AND_MEANING',
          promptText: 'Sens et vie spirituelle ?',
          participantA: {
            participantLabel: 'Participant A',
            selectedOptionKey: 'A',
            selectedOptionLabel: 'Communautaire',
            textResponse: null,
          },
          participantB: {
            participantLabel: 'Participant B',
            selectedOptionKey: 'B',
            selectedOptionLabel: 'Intérieure',
            textResponse: null,
          },
        },
        {
          orderIndex: 2,
          category: 'FUTURE_PLANS',
          promptText: 'Projet à cinq ans ?',
          participantA: {
            participantLabel: 'Participant A',
            selectedOptionKey: null,
            selectedOptionLabel: null,
            textResponse: 'Voyager, apprendre, construire un foyer stable.',
          },
          participantB: {
            participantLabel: 'Participant B',
            selectedOptionKey: null,
            selectedOptionLabel: null,
            textResponse: 'Construire un projet artistique indépendant.',
          },
        },
      ],
    };

    const result = await adapter.generateSummary(payload);
    expect(result.convergencePercentage).toBeGreaterThanOrEqual(0);
    expect(result.convergencePercentage).toBeLessThanOrEqual(100);
    expect(result.topicsToExplore).toContain('Sens et spiritualité');
    expect(NonJudgmentalSummaryGuard.inspect(result).isSafe).toBe(true);
  });

  it('handles empty items safely with neutral 50% thematic index', async () => {
    const result = await adapter.generateSummary({
      tierNumber: 1,
      faithMode: 'WITHOUT_FAITH',
      language: 'fr',
      items: [],
    });

    expect(result.convergencePercentage).toBe(50);
    expect(NonJudgmentalSummaryGuard.inspect(result).isSafe).toBe(true);
  });
});
