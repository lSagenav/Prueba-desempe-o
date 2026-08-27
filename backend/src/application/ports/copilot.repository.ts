import { AiContextItem, CopilotOutcome, EmbeddingCandidate } from '../../domain/models/copilot.models';
export const COPILOT_REPOSITORY = Symbol('COPILOT_REPOSITORY');
export interface RecordInteractionInput { question: string; answer: string | null; outcome: CopilotOutcome; provider: string; model: string; inputTokens: number; outputTokens: number; citations: Array<{ messageId: string; similarity: number }> }
export interface CopilotRepository {
  getEmbeddingCandidates(actorId: string, model: string, limit: number): Promise<EmbeddingCandidate[]>;
  storeEmbeddings(actorId: string, model: string, entries: Array<{ versionId: string; vector: number[] }>): Promise<void>;
  retrieveContext(actorId: string, vector: number[], limit: number, minimumSimilarity: number): Promise<AiContextItem[]>;
  recordInteraction(actorId: string, input: RecordInteractionInput): Promise<string>;
}
