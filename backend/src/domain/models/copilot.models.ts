export type CopilotOutcome = 'answered' | 'insufficient_context' | 'forbidden' | 'out_of_scope';

export interface EmbeddingCandidate { versionId: string; content: string }
export interface AiContextItem { messageId: string; channelId: string; authorName: string; content: string; createdAt: Date; similarity: number }
export interface CopilotCitation { messageId: string; channelId: string; authorName: string; excerpt: string; createdAt: Date; similarity: number; rank: number }
export interface CopilotResponse { interactionId: string; outcome: CopilotOutcome; answer: string | null; citations: CopilotCitation[] }
export interface AiGeneration { text: string; inputTokens: number; outputTokens: number }
