import { AiProvider } from '../../application/ports/ai-provider';

export function selectAiProvider(
  configuredProvider: string | undefined,
  gemini: AiProvider,
  openai: AiProvider,
): AiProvider {
  const selected = (configuredProvider ?? 'gemini').trim().toLowerCase();
  if (selected === 'gemini') return gemini;
  if (selected === 'openai') return openai;
  throw new Error(`Unsupported AI_PROVIDER "${selected}". Expected "gemini" or "openai".`);
}
