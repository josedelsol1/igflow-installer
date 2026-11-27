// src/main/ai/groq-engine.ts
import { generateObject } from 'ai';
import { createGroq } from '@ai-sdk/groq';
import { aiReplySchema } from './schema';
import type { AiEngine } from './responder';

/** Crea el engine de Groq. Lanza si no hay apiKey (el responder lo captura → ok:false). */
export function createGroqEngine(apiKey: string, model: string): AiEngine {
  return async ({ system, messages }) => {
    if (!apiKey) throw new Error('Groq API key no configurada');
    const groq = createGroq({ apiKey });
    const { object } = await generateObject({
      model: groq(model),
      schema: aiReplySchema,
      system,
      messages
    });
    return object;
  };
}
