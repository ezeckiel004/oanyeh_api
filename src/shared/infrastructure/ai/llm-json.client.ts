import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../config/env.schema';

export type AiProviderKind = EnvConfig['AI_PROVIDER'];

export interface LlmPromptOptions {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 25000;
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';

export const GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
] as const;

export function buildGeminiCandidateModels(preferredModel: string): string[] {
  const normalized = preferredModel.trim();
  const raw = normalized.length > 0 ? [normalized, ...GEMINI_FALLBACK_MODELS] : [...GEMINI_FALLBACK_MODELS];
  return Array.from(new Set(raw));
}

export function isRetryableGeminiModelError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return /\bHTTP (404|429|503)\b/.test(error.message);
}

@Injectable()
export class LlmJsonClient {
  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  get provider(): AiProviderKind {
    return this.configService.get('AI_PROVIDER', { infer: true });
  }

  get isConfigured(): boolean {
    const key = (this.configService.get('AI_API_KEY', { infer: true }) ?? '').trim();
    return this.provider !== 'heuristic' && key.length > 0;
  }

  async generateJson<T>(options: LlmPromptOptions): Promise<T> {
    const raw = await this.invokeProvider(options, true);
    const jsonText = extractJsonString(raw);
    return JSON.parse(jsonText) as T;
  }

  async generateText(options: LlmPromptOptions): Promise<string> {
    const raw = await this.invokeProvider(options, false);
    return raw.trim();
  }

  private async invokeProvider(options: LlmPromptOptions, expectJson: boolean): Promise<string> {
    const provider = this.provider;
    const apiKey = (this.configService.get('AI_API_KEY', { infer: true }) ?? '').trim();
    const configuredModel = (this.configService.get('AI_MODEL', { infer: true }) ?? '').trim();
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    if (provider === 'heuristic' || apiKey.length === 0) {
      throw new Error('Aucun fournisseur LLM externe configuré.');
    }

    switch (provider) {
      case 'gemini':
        return this.callGemini(
          apiKey,
          configuredModel || 'gemini-3.5-flash-lite',
          options,
          expectJson,
          timeoutMs,
        );
      case 'openai':
        return this.callOpenAi(
          apiKey,
          configuredModel || 'gpt-4o-mini',
          options,
          expectJson,
          timeoutMs,
        );
      case 'anthropic':
        return this.callAnthropic(
          apiKey,
          configuredModel || 'claude-3-5-sonnet-latest',
          options,
          timeoutMs,
        );
    }
  }

  private async callGemini(
    apiKey: string,
    model: string,
    options: LlmPromptOptions,
    expectJson: boolean,
    timeoutMs: number,
  ): Promise<string> {
    const candidatesToTry = buildGeminiCandidateModels(model);
    let lastError: unknown;

    for (let i = 0; i < candidatesToTry.length; i += 1) {
      const candidateModel = candidatesToTry[i];
      try {
        return await this.callGeminiModel(apiKey, candidateModel, options, expectJson, timeoutMs);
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

  private async callGeminiModel(
    apiKey: string,
    model: string,
    options: LlmPromptOptions,
    expectJson: boolean,
    timeoutMs: number,
  ): Promise<string> {
    const url = `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const generationConfig: Record<string, unknown> = {
      temperature: options.temperature ?? 0.5,
      maxOutputTokens: options.maxOutputTokens ?? 4096,
    };
    if (expectJson) {
      generationConfig.responseMimeType = 'application/json';
    }

    const data = await postJson(
      url,
      {},
      {
        systemInstruction: {
          parts: [{ text: options.systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: options.userPrompt }],
          },
        ],
        generationConfig,
      },
      'Gemini',
      timeoutMs,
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
      throw new Error('Réponse vide retournée par Gemini.');
    }
    return text;
  }

  private async callOpenAi(
    apiKey: string,
    model: string,
    options: LlmPromptOptions,
    expectJson: boolean,
    timeoutMs: number,
  ): Promise<string> {
    const body: Record<string, unknown> = {
      model,
      temperature: options.temperature ?? 0.5,
      max_tokens: options.maxOutputTokens ?? 4096,
      messages: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.userPrompt },
      ],
    };
    if (expectJson) {
      body.response_format = { type: 'json_object' };
    }

    const data = await postJson(
      OPENAI_URL,
      { Authorization: `Bearer ${apiKey}` },
      body,
      'OpenAI',
      timeoutMs,
    );

    const choices = data.choices as Array<{ message?: { content?: string } }> | undefined;
    const content = choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new Error('Réponse vide retournée par OpenAI.');
    }
    return content;
  }

  private async callAnthropic(
    apiKey: string,
    model: string,
    options: LlmPromptOptions,
    timeoutMs: number,
  ): Promise<string> {
    const data = await postJson(
      ANTHROPIC_URL,
      {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      {
        model,
        max_tokens: options.maxOutputTokens ?? 4096,
        temperature: options.temperature ?? 0.5,
        system: options.systemPrompt,
        messages: [{ role: 'user', content: options.userPrompt }],
      },
      'Anthropic',
      timeoutMs,
    );

    const content = data.content as Array<{ type?: string; text?: string }> | undefined;
    const textBlock = content?.find((block) => block.type === 'text');
    if (typeof textBlock?.text !== 'string' || textBlock.text.trim().length === 0) {
      throw new Error('Réponse vide retournée par Anthropic.');
    }
    return textBlock.text;
  }
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  providerLabel: string,
  timeoutMs: number,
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

function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    return trimmed;
  }

  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }

  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');

  if (firstArr >= 0 && lastArr > firstArr && (firstObj < 0 || firstArr < firstObj)) {
    return trimmed.slice(firstArr, lastArr + 1);
  }
  if (firstObj >= 0 && lastObj > firstObj) {
    return trimmed.slice(firstObj, lastObj + 1);
  }

  throw new Error('Réponse JSON introuvable dans la sortie du fournisseur IA.');
}
