import { Job } from 'bullmq';
import { GenerateTierSummaryUseCase } from '../../src/modules/summary/application/use-cases/generate-tier-summary.use-case';
import { MinimizedAiSummaryPayload } from '../../src/modules/summary/domain/policies/ai-payload-minimizer';
import { AnthropicSummaryAdapter } from '../../src/modules/summary/infrastructure/adapters/anthropic-summary.adapter';
import { GeminiSummaryAdapter } from '../../src/modules/summary/infrastructure/adapters/gemini-summary.adapter';
import { OpenAiSummaryAdapter } from '../../src/modules/summary/infrastructure/adapters/openai-summary.adapter';
import { PrismaSummaryRepository } from '../../src/modules/summary/infrastructure/prisma/prisma-summary.repository';
import {
  SummaryGenerateJobData,
  SummaryGenerationProcessor,
} from '../../src/modules/summary/infrastructure/processors/summary-generation.processor';
import { PiiRedactingLogger } from '../../src/shared/infrastructure/logging/pii-redacting.logger';
import { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service';
import { JOB_NAMES, QUEUE_NAMES } from '../../src/shared/infrastructure/queues/queue-names';

const SAMPLE_PAYLOAD: MinimizedAiSummaryPayload = {
  tierNumber: 1,
  faithMode: 'WITHOUT_FAITH',
  language: 'fr',
  items: [
    {
      orderIndex: 1,
      category: 'VALUES',
      promptText: 'Quelle valeur guide vos choix ?',
      participantA: {
        participantLabel: 'Participant A',
        selectedOptionKey: 'OPT_1',
        selectedOptionLabel: 'Bienveillance',
        textResponse: null,
      },
      participantB: {
        participantLabel: 'Participant B',
        selectedOptionKey: 'OPT_1',
        selectedOptionLabel: 'Bienveillance',
        textResponse: null,
      },
    },
  ],
};

const VALID_JSON_CONTENT = JSON.stringify({
  headline: 'Repères partagés',
  summaryText: 'Vous valorisez tous deux la bienveillance.',
  sharedPoints: ['Bienveillance'],
  topicsToExplore: ['Valeurs personnelles'],
  suggestedIcebreakers: ['Comment cultivez-vous cette valeur ?'],
  convergencePercentage: 88,
});

describe('Summary Infrastructure Adapters, Repository & Processor', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('External AI Adapters', () => {
    it('OpenAiSummaryAdapter calls OpenAI chat completions and parses JSON', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: VALID_JSON_CONTENT } }],
        }),
      }) as unknown as typeof fetch;

      const adapter = new OpenAiSummaryAdapter({ apiKey: 'sk-test', model: 'gpt-4o-mini' });
      const result = await adapter.generateSummary(SAMPLE_PAYLOAD);

      expect(adapter.source).toBe('AI_EXTERNAL');
      expect(result.convergencePercentage).toBe(88);
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.openai.com/v1/chat/completions',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('OpenAiSummaryAdapter rejects missing apiKey and non-ok HTTP status', async () => {
      const noKey = new OpenAiSummaryAdapter({ apiKey: '' });
      await expect(noKey.generateSummary(SAMPLE_PAYLOAD)).rejects.toThrow('AI_API_KEY');

      global.fetch = jest
        .fn()
        .mockResolvedValue({ ok: false, status: 503 }) as unknown as typeof fetch;
      const adapter = new OpenAiSummaryAdapter({ apiKey: 'sk-test' });
      await expect(adapter.generateSummary(SAMPLE_PAYLOAD)).rejects.toThrow('503');
    });

    it('GeminiSummaryAdapter calls Gemini generateContent and extracts fenced JSON', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: `\`\`\`json\n${VALID_JSON_CONTENT}\n\`\`\`` }],
              },
            },
          ],
        }),
      }) as unknown as typeof fetch;

      const adapter = new GeminiSummaryAdapter({ apiKey: 'gem-key' });
      const result = await adapter.generateSummary(SAMPLE_PAYLOAD);

      expect(adapter.source).toBe('AI_EXTERNAL');
      expect(result.headline).toBe('Repères partagés');
    });

    it('AnthropicSummaryAdapter calls Anthropic messages API and parses JSON', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          content: [{ type: 'text', text: VALID_JSON_CONTENT }],
        }),
      }) as unknown as typeof fetch;

      const adapter = new AnthropicSummaryAdapter({ apiKey: 'ant-key' });
      const result = await adapter.generateSummary(SAMPLE_PAYLOAD);

      expect(adapter.source).toBe('AI_EXTERNAL');
      expect(result.convergencePercentage).toBe(88);
    });
  });

  describe('PrismaSummaryRepository', () => {
    it('returns null when journey does not exist and maps lookup & generation bundles', async () => {
      const prismaStub = {
        duoJourney: { findUnique: jest.fn() },
        journeyTierProgress: { findUnique: jest.fn() },
        journeyAnswer: { findMany: jest.fn() },
        userConsent: { findMany: jest.fn() },
        tierSummary: { upsert: jest.fn() },
      };

      const repo = new PrismaSummaryRepository(prismaStub as unknown as PrismaService);

      prismaStub.duoJourney.findUnique.mockResolvedValueOnce(null);
      expect(
        await repo.findTierSummaryLookup('11111111-1111-4111-8111-111111111111', 1),
      ).toBeNull();

      prismaStub.duoJourney.findUnique.mockResolvedValueOnce({
        id: '11111111-1111-4111-8111-111111111111',
        participantAId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        participantBId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        faithMode: 'WITHOUT_FAITH',
        status: 'ACTIVE',
        totalTiers: 5,
      });
      prismaStub.journeyTierProgress.findUnique.mockResolvedValueOnce(null);
      const noTierLookup = await repo.findTierSummaryLookup(
        '11111111-1111-4111-8111-111111111111',
        1,
      );
      expect(noTierLookup?.tier).toBeNull();

      prismaStub.duoJourney.findUnique.mockResolvedValueOnce(null);
      expect(await repo.findGenerationBundle('11111111-1111-4111-8111-111111111111', 1)).toBeNull();

      prismaStub.tierSummary.upsert.mockResolvedValueOnce({
        id: '33333333-3333-4333-8333-333333333333',
        tierProgressId: '22222222-2222-4222-8222-222222222222',
        journeyId: '11111111-1111-4111-8111-111111111111',
        tierNumber: 1,
        status: 'FAILED',
        source: 'HEURISTIC_FALLBACK',
        headline: null,
        summaryText: null,
        sharedPoints: [],
        topicsToExplore: [],
        suggestedIcebreakers: [],
        convergencePercentage: null,
        failureReason: 'Erreur test',
        generatedAt: null,
      });
      const failed = await repo.saveFailedSummary({
        summaryId: '33333333-3333-4333-8333-333333333333',
        tierProgressId: '22222222-2222-4222-8222-222222222222',
        journeyId: '11111111-1111-4111-8111-111111111111',
        tierNumber: 1,
        source: 'HEURISTIC_FALLBACK',
        failureReason: 'Erreur test',
      });
      expect(failed.status).toBe('FAILED');
      expect(failed.failureReason).toBe('Erreur test');
    });
  });

  describe('SummaryGenerationProcessor', () => {
    it('is decorated for summary-generation queue and executes GenerateTierSummaryUseCase', async () => {
      const queueMetadata = Reflect.getMetadata(
        'bullmq:processor_metadata',
        SummaryGenerationProcessor,
      ) as { name?: string } | undefined;
      expect(queueMetadata?.name).toBe(QUEUE_NAMES.SUMMARY_GENERATION);

      const useCaseMock = {
        execute: jest
          .fn()
          .mockResolvedValueOnce({
            summary: {
              id: '33333333-3333-4333-8333-333333333333',
              status: 'READY',
              source: 'HEURISTIC_FALLBACK',
            },
            usedFallback: false,
            fallbackReason: null,
            alreadyReady: false,
          })
          .mockRejectedValueOnce(new Error('DB down')),
      } as unknown as GenerateTierSummaryUseCase;

      const logs: string[] = [];
      const logger = new PiiRedactingLogger((line) => logs.push(line), 'test');
      const processor = new SummaryGenerationProcessor(useCaseMock, logger);

      await processor.process({
        id: 'job-unknown',
        name: 'other.job',
        data: {},
      } as unknown as Job<SummaryGenerateJobData>);
      expect(useCaseMock.execute).not.toHaveBeenCalled();

      await processor.process({
        id: 'job-1',
        name: JOB_NAMES.GENERATE_TIER_SUMMARY,
        data: {
          journeyId: '11111111-1111-4111-8111-111111111111',
          tierNumber: 1,
          tierProgressId: '22222222-2222-4222-8222-222222222222',
          summaryId: '33333333-3333-4333-8333-333333333333',
          correlationId: 'corr-1',
        },
      } as unknown as Job<SummaryGenerateJobData>);

      expect(useCaseMock.execute).toHaveBeenCalledWith({
        journeyId: '11111111-1111-4111-8111-111111111111',
        tierNumber: 1,
        tierProgressId: '22222222-2222-4222-8222-222222222222',
        summaryId: '33333333-3333-4333-8333-333333333333',
        correlationId: 'corr-1',
      });
      expect(logs.some((line) => line.includes('summary.worker.job_completed'))).toBe(true);

      await expect(
        processor.process({
          id: 'job-2',
          name: JOB_NAMES.GENERATE_TIER_SUMMARY,
          data: {
            journeyId: '11111111-1111-4111-8111-111111111111',
            tierNumber: 1,
            tierProgressId: '22222222-2222-4222-8222-222222222222',
            summaryId: '33333333-3333-4333-8333-333333333333',
          },
        } as unknown as Job<SummaryGenerateJobData>),
      ).rejects.toThrow('DB down');
      expect(logs.some((line) => line.includes('summary.worker.job_failed'))).toBe(true);
    });
  });
});
