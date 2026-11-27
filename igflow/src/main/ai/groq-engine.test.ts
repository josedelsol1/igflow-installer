import { describe, expect, it } from 'vitest';
import { createGroqEngine } from './groq-engine';

describe('createGroqEngine', () => {
  it('sin apiKey: rechaza con /Groq API key/ sin llamar a la red', async () => {
    const engine = createGroqEngine('', 'llama-3.3-70b-versatile');

    await expect(
      engine({ system: '', messages: [{ role: 'user', content: 'x' }] })
    ).rejects.toThrow(/Groq API key/);
  });
});
