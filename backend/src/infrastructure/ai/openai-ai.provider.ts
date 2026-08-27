import { Injectable } from '@nestjs/common';
import { AiProvider, EmbeddingResult } from '../../application/ports/ai-provider';
import { AiGeneration } from '../../domain/models/copilot.models';

const EMBEDDING_DIMENSIONS = 1536;

@Injectable()
export class OpenAiProvider implements AiProvider {
  readonly name = 'openai';
  readonly generationModel = process.env.OPENAI_CHAT_MODEL ?? 'gpt-4.1-mini';
  readonly embeddingModel = process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small';
  private readonly baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');

  async embed(inputs: string[]): Promise<EmbeddingResult> {
    if (!inputs.length) return { vectors: [], inputTokens: 0 };
    const body = await this.request<EmbeddingResponse>('/embeddings', {
      model: this.embeddingModel,
      input: inputs,
      encoding_format: 'float',
      dimensions: EMBEDDING_DIMENSIONS,
    });
    const vectors = [...body.data]
      .sort((left, right) => left.index - right.index)
      .map((item) => item.embedding);
    if (vectors.length !== inputs.length || vectors.some((vector) => vector.length !== EMBEDDING_DIMENSIONS)) {
      throw new Error('Embedding provider returned an incompatible vector dimension');
    }
    return { vectors, inputTokens: body.usage?.total_tokens ?? 0 };
  }

  async generate(systemPrompt: string, userPrompt: string): Promise<AiGeneration> {
    const body = await this.request<ResponsesResult>('/responses', {
      model: this.generationModel,
      instructions: systemPrompt,
      input: userPrompt,
      temperature: 0.1,
      max_output_tokens: 700,
    });
    const text = body.output_text ?? body.output
      ?.flatMap((item) => item.content ?? [])
      .find((item) => item.type === 'output_text')?.text;
    if (!text?.trim()) throw new Error('AI provider returned no text');
    return {
      text: text.trim(),
      inputTokens: body.usage?.input_tokens ?? 0,
      outputTokens: body.usage?.output_tokens ?? 0,
    };
  }

  private async request<T>(path: string, payload: unknown): Promise<T> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is required when AI_PROVIDER=openai');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) return response.json() as Promise<T>;
      const detail = (await response.text()).replace(/\s+/g, ' ').slice(0, 400);
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
        continue;
      }
      throw new Error(`AI provider request failed (${response.status}): ${detail}`);
    }
    throw new Error('AI provider request failed after retries');
  }
}

interface EmbeddingResponse {
  data: Array<{ index: number; embedding: number[] }>;
  usage?: { total_tokens?: number };
}

interface ResponsesResult {
  output_text?: string;
  output?: Array<{ content?: Array<{ type: string; text?: string }> }>;
  usage?: { input_tokens?: number; output_tokens?: number };
}
