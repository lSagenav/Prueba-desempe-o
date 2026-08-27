import { Injectable } from '@nestjs/common';
import { AiProvider, EmbeddingResult } from '../../application/ports/ai-provider';
import { AiGeneration } from '../../domain/models/copilot.models';

const EMBEDDING_DIMENSIONS = 1536;

@Injectable()
export class GeminiAiProvider implements AiProvider {
  readonly name = 'gemini';
  readonly generationModel = process.env.GEMINI_CHAT_MODEL ?? 'gemini-3.5-flash-lite';
  readonly embeddingModel = process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001';
  private readonly baseUrl = process.env.GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta';

  async embed(inputs: string[]): Promise<EmbeddingResult> {
    if (!inputs.length) return { vectors: [], inputTokens: 0 };
    const body = await this.request<BatchEmbeddingResponse>(
      `/models/${this.embeddingModel}:batchEmbedContents`,
      {
        requests: inputs.map((text) => ({
          model: `models/${this.embeddingModel}`,
          content: { parts: [{ text }] },
          taskType: 'RETRIEVAL_DOCUMENT',
          outputDimensionality: EMBEDDING_DIMENSIONS,
        })),
      },
    );
    const vectors = body.embeddings.map((item) => item.values);
    if (vectors.length !== inputs.length || vectors.some((vector) => vector.length !== EMBEDDING_DIMENSIONS)) {
      throw new Error('Embedding provider returned an incompatible vector dimension');
    }
    return { vectors, inputTokens: 0 };
  }

  async generate(systemPrompt: string, userPrompt: string): Promise<AiGeneration> {
    const body = await this.request<GenerateContentResponse>(
      `/models/${this.generationModel}:generateContent`,
      {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 700 },
      },
    );
    const text = body.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
      .trim();
    if (!text) throw new Error('AI provider returned no text');
    return {
      text,
      inputTokens: body.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: body.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }

  private async request<T>(path: string, payload: unknown): Promise<T> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY is required for Copilot');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(`${this.baseUrl}${path}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) return response.json() as Promise<T>;

      const detail = (await response.text()).replace(/\s+/g, ' ').slice(0, 400);
      if ((response.status === 429 || response.status === 503) && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
        continue;
      }
      throw new Error(`AI provider request failed (${response.status}): ${detail}`);
    }
    throw new Error('AI provider request failed after retries');
  }
}

interface BatchEmbeddingResponse {
  embeddings: Array<{ values: number[] }>;
}

interface GenerateContentResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}
