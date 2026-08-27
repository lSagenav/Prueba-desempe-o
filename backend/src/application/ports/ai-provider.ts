import { AiGeneration } from '../../domain/models/copilot.models';
export const AI_PROVIDER = Symbol('AI_PROVIDER');
export interface EmbeddingResult { vectors: number[][]; inputTokens: number }
export interface AiProvider {
  readonly name: string; readonly generationModel: string; readonly embeddingModel: string;
  embed(inputs: string[]): Promise<EmbeddingResult>;
  generate(systemPrompt: string, userPrompt: string): Promise<AiGeneration>;
}
