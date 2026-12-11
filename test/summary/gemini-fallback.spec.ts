import { ConfigService } from '@nestjs/config';
import { GetTierSummaryUseCase } from '../../src/modules/summary/application/use-cases/get-tier-summary.use-case';
import { GeminiSummaryAdapter } from '../../src/modules/summary/infrastructure/adapters/gemini-summary.adapter';
import { LlmJsonClient } from '../../src/shared/infrastructure/ai/llm-json.client';

describe('Gemini fallback & GetTierSummaryUseCase stale PENDING self-heal', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('LlmJsonClient falls back to next Gemini model when first returns 503 or 404', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        text: async () => '{"error":{"message":"high demand"}}',
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  { text: 'internal thought', thought: true },
                  { text: 'Bonjour à vous deux !' },
                ],
              },
            },
          ],
        }),
      });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const config = {
      get: (key: string) => {
        if (key === 'AI_PROVIDER') return 'gemini';
        if (key === 'AI_API_KEY') return 'test-key';
        if (key === 'AI_MODEL') return 'gemini-3.5-flash-lite';
        return '';
      },
    } as unknown as ConfigService<never, true>;

    const client = new LlmJsonClient(config);
    const reply = await client.generateText({
      systemPrompt: 'sys',
      userPrompt: 'usr',
    });

    expect(reply).toBe('Bonjour à vous deux !');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('gemini-3.5-flash-lite');
    expect(String(fetchMock.mock.calls[1][0])).toContain('gemini-3.1-flash-lite-preview');
  });

  it('GeminiSummaryAdapter falls back on 404 and succeeds on next Gemini model', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => '{"error":{"message":"deprecated"}}',
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      headline: 'Un beau premier échange',
                      summaryText: 'Vous partagez une belle curiosité.',
                      sharedPoints: ['Humour'],
                      topicsToExplore: ['Projets'],
                      suggestedIcebreakers: ['Et demain ?'],
                      convergencePercentage: 80,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const adapter = new GeminiSummaryAdapter({
      apiKey: 'test-key',
      model: 'gemini-2.5-flash',
    });

    const summary = await adapter.generateSummary({
      tierNumber: 1,
      faithMode: 'WITHOUT_FAITH',
      language: 'fr',
      items: [],
    });

    expect(summary.headline).toBe('Un beau premier échange');
    expect(summary.convergencePercentage).toBe(80);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('gemini-2.5-flash');
    expect(String(fetchMock.mock.calls[1][0])).toContain('gemini-3.5-flash-lite');
  });

  it('does not self-heal a fresh PENDING summary before staleness threshold', async () => {
    const now = new Date('2026-12-11T09:00:00.000Z');
    const summaryRepo = {
      findTierSummaryLookup: jest.fn().mockResolvedValue({
        journey: {
          id: '11111111-1111-4111-8111-111111111111',
          participantAId: '22222222-2222-4222-8222-222222222222',
          participantBId: '33333333-3333-4333-8333-333333333333',
          faithMode: 'WITHOUT_FAITH',
          status: 'ACTIVE',
          totalTiers: 30,
        },
        tier: {
          id: '44444444-4444-4444-8444-444444444444',
          journeyId: '11111111-1111-4111-8111-111111111111',
          tierNumber: 1,
          status: 'COMPLETED',
          questionsCount: 10,
          completedAt: now,
        },
        summary: {
          id: '55555555-5555-4555-8555-555555555555',
          tierProgressId: '44444444-4444-4444-8444-444444444444',
          journeyId: '11111111-1111-4111-8111-111111111111',
          tierNumber: 1,
          status: 'PENDING',
          source: 'HEURISTIC_FALLBACK',
          headline: null,
          summaryText: null,
          sharedPoints: [],
          topicsToExplore: [],
          suggestedIcebreakers: [],
          convergencePercentage: null,
          failureReason: null,
          generatedAt: null,
        },
      }),
    };
    const genUseCase = { execute: jest.fn() };
    const clock = { now: () => now, todayUtcDateString: () => '2026-12-11' };

    const useCase = new GetTierSummaryUseCase(
      summaryRepo as never,
      genUseCase as never,
      clock,
    );

    const output = await useCase.execute({
      userId: '22222222-2222-4222-8222-222222222222',
      journeyId: '11111111-1111-4111-8111-111111111111',
      tierNumber: 1,
    });

    expect(output.status).toBe('PENDING');
    expect(genUseCase.execute).not.toHaveBeenCalled();
  });

  it('self-heals a stale PENDING summary (>= 15s old) and returns READY summary', async () => {
    const completedAt = new Date('2026-12-11T09:00:00.000Z');
    const now = new Date('2026-12-11T09:00:30.000Z');
    const summaryRepo = {
      findTierSummaryLookup: jest.fn().mockResolvedValue({
        journey: {
          id: '11111111-1111-4111-8111-111111111111',
          participantAId: '22222222-2222-4222-8222-222222222222',
          participantBId: '33333333-3333-4333-8333-333333333333',
          faithMode: 'WITHOUT_FAITH',
          status: 'ACTIVE',
          totalTiers: 30,
        },
        tier: {
          id: '44444444-4444-4444-8444-444444444444',
          journeyId: '11111111-1111-4111-8111-111111111111',
          tierNumber: 1,
          status: 'COMPLETED',
          questionsCount: 10,
          completedAt,
        },
        summary: {
          id: '55555555-5555-4555-8555-555555555555',
          tierProgressId: '44444444-4444-4444-8444-444444444444',
          journeyId: '11111111-1111-4111-8111-111111111111',
          tierNumber: 1,
          status: 'PENDING',
          source: 'HEURISTIC_FALLBACK',
          headline: null,
          summaryText: null,
          sharedPoints: [],
          topicsToExplore: [],
          suggestedIcebreakers: [],
          convergencePercentage: null,
          failureReason: null,
          generatedAt: null,
        },
      }),
    };
    const genUseCase = {
      execute: jest.fn().mockResolvedValue({
        summary: {
          id: '55555555-5555-4555-8555-555555555555',
          tierProgressId: '44444444-4444-4444-8444-444444444444',
          journeyId: '11111111-1111-4111-8111-111111111111',
          tierNumber: 1,
          status: 'READY',
          source: 'AI_EXTERNAL',
          headline: 'Découverte mutuelle',
          summaryText: 'Un bel élan commun.',
          sharedPoints: ['Sincérité'],
          topicsToExplore: ['Voyages'],
          suggestedIcebreakers: ['Quel prochain rêve ?'],
          convergencePercentage: 84,
          failureReason: null,
          generatedAt: now,
        },
        usedFallback: false,
        alreadyReady: false,
      }),
    };
    const clock = { now: () => now, todayUtcDateString: () => '2026-12-11' };

    const useCase = new GetTierSummaryUseCase(
      summaryRepo as never,
      genUseCase as never,
      clock,
    );

    const output = await useCase.execute({
      userId: '22222222-2222-4222-8222-222222222222',
      journeyId: '11111111-1111-4111-8111-111111111111',
      tierNumber: 1,
    });

    expect(genUseCase.execute).toHaveBeenCalledTimes(1);
    expect(output.status).toBe('READY');
    expect(output.source).toBe('AI_EXTERNAL');
    expect(output.headline).toBe('Découverte mutuelle');
  });
});
