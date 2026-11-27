import { describe, expect, it } from 'vitest';
import { createEngine } from './engine-factory';
import { DEFAULT_CONFIG } from '../config/config-store';

describe('createEngine', () => {
  it('aiProvider:groq con groqApiKey vacía: rechaza con /Groq API key/', async () => {
    const config = { ...DEFAULT_CONFIG, aiProvider: 'groq' as const, groqApiKey: '' };
    const engine = createEngine(config);

    await expect(
      engine({ system: '', messages: [{ role: 'user', content: 'x' }] })
    ).rejects.toThrow(/Groq API key/);
  });

  it('aiProvider:openai con openaiApiKey vacía: rechaza con /OpenAI API key/', async () => {
    const config = { ...DEFAULT_CONFIG, aiProvider: 'openai' as const, openaiApiKey: '' };
    const engine = createEngine(config);

    await expect(
      engine({ system: '', messages: [{ role: 'user', content: 'x' }] })
    ).rejects.toThrow(/OpenAI API key/);
  });
});
