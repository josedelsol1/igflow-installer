// src/main/ai/engine-factory.ts
import type { AppConfig } from '../config/config-store';
import type { AiEngine } from './responder';
import { createOpenAiEngine } from './openai-engine';
import { createGroqEngine } from './groq-engine';

/** Elige el engine de IA según config.aiProvider. */
export function createEngine(config: AppConfig): AiEngine {
  if (config.aiProvider === 'groq') return createGroqEngine(config.groqApiKey, config.groqModel);
  return createOpenAiEngine(config.openaiApiKey, config.aiModel);
}
