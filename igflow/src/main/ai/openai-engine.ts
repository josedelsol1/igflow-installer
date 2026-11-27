import { generateObject } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { aiReplySchema } from './schema';
import type { AiEngine } from './responder';

/** Crea el engine real. Lanza si no hay apiKey (el responder lo captura y devuelve ok:false). */
export function createOpenAiEngine(apiKey: string, model: string): AiEngine {
  return async ({ system, messages }) => {
    if (!apiKey) throw new Error('OpenAI API key no configurada');
    const openai = createOpenAI({ apiKey });
    const { object } = await generateObject({
      model: openai(model),
      schema: aiReplySchema,
      system,
      messages
    });
    return object;
  };
}
