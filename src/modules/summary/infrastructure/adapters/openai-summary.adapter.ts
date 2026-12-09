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

export interface OpenAiAdapterOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

export class OpenAiSummaryAdapter implements IAiSummaryPort {
  readonly source: SummarySource = 'AI_EXTERNAL';
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(private readonly options: OpenAiAdapterOptions) {
    this.model =
      options.model && options.model.trim().length > 0 ? options.model.trim() : 'gpt-4o-mini';
    this.baseUrl = options.baseUrl ?? 'https://api.openai.com/v1';
  }

  async generateSummary(payload: MinimizedAiSummaryPayload): Promise<AiGeneratedSummaryCandidate> {
    if (!this.options.apiKey || this.options.apiKey.trim().length === 0) {
      throw new Error('AI_API_KEY manquante pour le fournisseur OpenAI.');
    }

    const data = await postAiJson(
      `${this.baseUrl}/chat/completions`,
      {
        Authorization: `Bearer ${this.options.apiKey}`,
      },
      {
        model: this.model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildR5SystemPrompt() },
          { role: 'user', content: buildR5UserPrompt(payload) },
        ],
      },
      'OpenAI',
    );

    const choices = data.choices as Array<{ message?: { content?: string } }> | undefined;
    const content = choices?.[0]?.message?.content;
    if (typeof content !== 'string') {
      throw new Error('Contenu absent dans la réponse OpenAI.');
    }

    return parseExternalAiSummaryJson(content);
  }
}
