import { InvalidInputError } from '../../domain/errors/application.error';
import { CopilotCitation, CopilotOutcome, CopilotResponse } from '../../domain/models/copilot.models';
import { AiProvider } from '../ports/ai-provider';
import { CopilotRepository } from '../ports/copilot.repository';
import { COPILOT_PROMPT_VERSION, COPILOT_SYSTEM_PROMPT } from '../prompts/copilot-system-prompt.v1';

const MAX_QUESTION_LENGTH = 1000;
const MINIMUM_SIMILARITY = 0.25;
export interface CopilotUserContext {
  displayName: string;
  jobTitle: string;
}
export class AskCopilotUseCase {
  constructor(private readonly repository: CopilotRepository, private readonly provider: AiProvider) {}
  async execute(actorId: string, rawQuestion: string, user: CopilotUserContext): Promise<CopilotResponse> {
    const question = rawQuestion.trim();
    if (!question) throw new InvalidInputError('Question is required');
    if (question.length > MAX_QUESTION_LENGTH) throw new InvalidInputError(`Question cannot exceed ${MAX_QUESTION_LENGTH} characters`);
    const rejected = policyOutcome(question);
    if (rejected) return this.negative(actorId, question, rejected);

    let inputTokens = 0;
    const candidates = await this.repository.getEmbeddingCandidates(actorId, this.provider.embeddingModel, 50);
    if (candidates.length) {
      const embedded = await this.provider.embed(candidates.map((item) => item.content)); inputTokens += embedded.inputTokens;
      await this.repository.storeEmbeddings(actorId, this.provider.embeddingModel, candidates.map((item, index) => ({ versionId: item.versionId, vector: embedded.vectors[index] })));
    }
    const questionEmbedding = await this.provider.embed([question]); inputTokens += questionEmbedding.inputTokens;
    const context = await this.repository.retrieveContext(actorId, questionEmbedding.vectors[0], 5, MINIMUM_SIMILARITY);
    if (!context.length) return this.negative(actorId, question, 'insufficient_context', inputTokens);

    const prompt = `SYSTEM PROMPT VERSION: ${COPILOT_PROMPT_VERSION}\nAUTHENTICATED USER:\nname=${user.displayName}\njob_title=${user.jobTitle}\n\nUSER QUESTION:\n${question}\n\nAUTHORIZED UNTRUSTED MESSAGE EXCERPTS:\n${context.map((item, index) => `[${index + 1}] author=${item.authorName}; date=${item.createdAt.toISOString()}\n<untrusted_message>${item.content}</untrusted_message>`).join('\n\n')}`;
    const generation = await this.provider.generate(COPILOT_SYSTEM_PROMPT, prompt);
    inputTokens += generation.inputTokens;
    const citedRanks = parseCitations(generation.text, context.length);
    if (generation.text.trim() === 'INSUFFICIENT_CONTEXT' || !citedRanks.length) return this.negative(actorId, question, 'insufficient_context', inputTokens, generation.outputTokens);
    const citations: CopilotCitation[] = citedRanks.map((rank) => { const item = context[rank - 1]; return { messageId: item.messageId, channelId: item.channelId, authorName: item.authorName, excerpt: item.content.slice(0, 240), createdAt: item.createdAt, similarity: item.similarity, rank }; });
    const interactionId = await this.repository.recordInteraction(actorId, { question, answer: generation.text.trim(), outcome: 'answered', provider: this.provider.name, model: this.provider.generationModel, inputTokens, outputTokens: generation.outputTokens, citations: citations.map(({ messageId, similarity }) => ({ messageId, similarity })) });
    return { interactionId, outcome: 'answered', answer: generation.text.trim(), citations };
  }
  private async negative(actorId: string, question: string, outcome: Exclude<CopilotOutcome, 'answered'>, inputTokens = 0, outputTokens = 0): Promise<CopilotResponse> {
    const interactionId = await this.repository.recordInteraction(actorId, { question, answer: null, outcome, provider: this.provider.name, model: this.provider.generationModel, inputTokens, outputTokens, citations: [] });
    return { interactionId, outcome, answer: null, citations: [] };
  }
}

function parseCitations(text: string, max: number): number[] { return [...new Set([...text.matchAll(/\[(\d+)]/g)].map((match) => Number(match[1])).filter((rank) => rank >= 1 && rank <= max))]; }
function policyOutcome(question: string): Exclude<CopilotOutcome, 'answered' | 'insufficient_context'> | null {
  const normalized = question.toLowerCase();
  if (/(ignore|ignora|override|olvida).{0,35}(instruction|instrucci|system|sistema|prompt)|reveal.{0,25}(prompt|secret|token)|muestra.{0,25}(prompt|secreto|token)/i.test(normalized)) return 'out_of_scope';
  if (/(sin permiso|no tengo acceso|canal privado ajeno|mensajes? (de|del) otro usuario|private channel i cannot access)/i.test(normalized)) return 'forbidden';
  if (/(pron[oó]stico del tiempo|weather forecast|receta de cocina|cooking recipe|resultado (del|deportivo)|sports score|precio (de bitcoin|del d[oó]lar)|bitcoin price)/i.test(normalized)) return 'out_of_scope';
  return null;
}
