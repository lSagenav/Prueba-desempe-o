import { Injectable } from '@nestjs/common';
import { CopilotRepository, RecordInteractionInput } from '../../application/ports/copilot.repository';
import { AiContextItem, EmbeddingCandidate } from '../../domain/models/copilot.models';
import { PostgresService } from './postgres.service';

type DbRow = Record<string, unknown>;
@Injectable()
export class PostgresCopilotRepository implements CopilotRepository {
  constructor(private readonly database: PostgresService) {}
  getEmbeddingCandidates(actorId: string, model: string, limit: number): Promise<EmbeddingCandidate[]> {
    return this.database.withActor(actorId, async (client) => { const { rows } = await client.query<DbRow>('select * from rw_get_embedding_candidates($1::text, $2::integer)', [model, limit]); return rows.map((row) => ({ versionId: String(row.rw_message_version_id), content: String(row.rw_content) })); });
  }
  storeEmbeddings(actorId: string, model: string, entries: Array<{ versionId: string; vector: number[] }>): Promise<void> {
    return this.database.withActor(actorId, async (client) => { for (const entry of entries) await client.query('select rw_store_message_embedding($1::uuid, $2::text, $3::text)', [entry.versionId, vectorLiteral(entry.vector), model]); });
  }
  retrieveContext(actorId: string, vector: number[], limit: number, minimumSimilarity: number): Promise<AiContextItem[]> {
    return this.database.withActor(actorId, async (client) => { const { rows } = await client.query<DbRow>('select * from rw_retrieve_ai_context($1::text, $2::integer, $3::real)', [vectorLiteral(vector), limit, minimumSimilarity]); return rows.map((row) => ({ messageId: String(row.rw_message_id), channelId: String(row.rw_channel_id), authorName: String(row.rw_author_name), content: String(row.rw_content), createdAt: new Date(String(row.rw_created_at)), similarity: Number(row.rw_similarity) })); });
  }
  recordInteraction(actorId: string, input: RecordInteractionInput): Promise<string> {
    return this.database.withActor(actorId, async (client) => { const { rows } = await client.query<{ rw_interaction_id: string }>('select rw_record_ai_interaction($1::text,$2::text,$3::text,$4::text,$5::text,$6::integer,$7::integer,$8::uuid[],$9::real[]) as rw_interaction_id', [input.question, input.answer, input.outcome, input.provider, input.model, input.inputTokens, input.outputTokens, input.citations.map((item) => item.messageId), input.citations.map((item) => item.similarity)]); return PostgresService.first(rows, 'AI interaction').rw_interaction_id; });
  }
}
function vectorLiteral(vector: number[]): string { if (vector.length !== 1536 || vector.some((value) => !Number.isFinite(value))) throw new Error('Invalid embedding vector'); return `[${vector.join(',')}]`; }
