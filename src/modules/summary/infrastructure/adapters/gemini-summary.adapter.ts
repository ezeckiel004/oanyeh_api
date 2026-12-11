import {
  buildGeminiCandidateModels,
  isRetryableGeminiModelError,
} from '../../../../shared/infrastructure/ai/llm-json.client';
import { SummarySource } from '../../domain/entities/summary-types';
import { MinimizedAiSummaryPayload } from '../../domain/policies/ai-payload-minimizer';
import { AiGeneratedSummaryCandidate } from '../../domain/policies/non-judgmental-summary.guard';
import { IAiSummaryPort } from '../../domain/ports/ai-summary.port';
import {
  buildR5SystemPrompt,
  buildR5UserPrompt,
  parseExternalAiSummaryJson,
  postAiJson,
} from './ai-http-response.parser';

export interface GeminiAdapterOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

export class GeminiSummaryAdapter implements IAiSummaryPort {
  readonly source: SummarySource = 'AI_EXTERNAL';
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(private readonly options: GeminiAdapterOptions) {
    this.model =
      options.model && options.model.trim().length > 0
        ? options.model.trim()
        : 'gemini-3.5-flash-lite';
    this.baseUrl = options.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta';
  }

  async generateSummary(payload: MinimizedAiSummaryPayload): Promise<AiGeneratedSummaryCandidate> {
    if (!this.options.apiKey || this.options.apiKey.trim().length === 0) {
      throw new Error('AI_API_KEY manquante pour le fournisseur Gemini.');
    }

    const candidatesToTry = buildGeminiCandidateModels(this.model);
    let lastError: unknown;

    for (let i = 0; i < candidatesToTry.length; i += 1) {
      const candidateModel = candidatesToTry[i];
      try {
        return await this.generateSummaryWithModel(candidateModel, payload);
      } catch (error) {
        lastError = error;
        const hasNext = i < candidatesToTry.length - 1;
        if (!hasNext || !isRetryableGeminiModelError(error)) {
          throw error;
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error('Gemini indisponible.');
  }

  private async generateSummaryWithModel(
    model: string,
    payload: MinimizedAiSummaryPayload,
  ): Promise<AiGeneratedSummaryCandidate> {
    const url = `${this.baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.options.apiKey)}`;
    const data = await postAiJson(
      url,
      {},
      {
        systemInstruction: {
          parts: [{ text: buildR5SystemPrompt() }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: buildR5UserPrompt(payload) }],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      },
      'Gemini',
    );

    const candidates = data.candidates as
      | Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
      | undefined;
    const parts = candidates?.[0]?.content?.parts ?? [];
    const textParts = parts
      .filter((part) => part.thought !== true && typeof part.text === 'string')
      .map((part) => part.text as string);
    const text =
      textParts.length > 0
        ? textParts.join('')
        : parts.find((part) => typeof part.text === 'string')?.text;
    if (typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('Contenu absent dans la réponse Gemini.');
    }

    return parseExternalAiSummaryJson(text);
  }
}
