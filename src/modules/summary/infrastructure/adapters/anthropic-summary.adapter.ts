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

export interface AnthropicAdapterOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

export class AnthropicSummaryAdapter implements IAiSummaryPort {
  readonly source: SummarySource = 'AI_EXTERNAL';
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(private readonly options: AnthropicAdapterOptions) {
    this.model =
      options.model && options.model.trim().length > 0
        ? options.model.trim()
        : 'claude-3-5-haiku-latest';
    this.baseUrl = options.baseUrl ?? 'https://api.anthropic.com/v1';
  }

  async generateSummary(payload: MinimizedAiSummaryPayload): Promise<AiGeneratedSummaryCandidate> {
    if (!this.options.apiKey || this.options.apiKey.trim().length === 0) {
      throw new Error('AI_API_KEY manquante pour le fournisseur Anthropic.');
    }

    const data = await postAiJson(
      `${this.baseUrl}/messages`,
      {
        'x-api-key': this.options.apiKey,
        'anthropic-version': '2023-06-01',
      },
      {
        model: this.model,
        max_tokens: 1024,
        temperature: 0.4,
        system: buildR5SystemPrompt(),
        messages: [
          {
            role: 'user',
            content: buildR5UserPrompt(payload),
          },
        ],
      },
      'Anthropic',
    );

    const contentBlocks = data.content as Array<{ type?: string; text?: string }> | undefined;
    const textBlock = contentBlocks?.find(
      (block) => block.type === 'text' && typeof block.text === 'string',
    );
    if (!textBlock?.text) {
      throw new Error('Contenu absent dans la réponse Anthropic.');
    }

    return parseExternalAiSummaryJson(textBlock.text);
  }
}
