import { describe, expect, it, vi } from 'vitest';
import { buildMessages, createAiResponder, type AiEngine } from './responder';
import type { ChatMessageDto } from '../../shared/dtos';

const chatMsg = (over: Partial<ChatMessageDto> = {}): ChatMessageDto => ({
  id: 'm1',
  direction: 'in',
  text: 'hola',
  at: 1,
  ...over
});

describe('buildMessages', () => {
  it('mapea in->user y out->assistant en orden', () => {
    const history: ChatMessageDto[] = [
      chatMsg({ id: 'm1', direction: 'in', text: 'hola', at: 1 }),
      chatMsg({ id: 'm2', direction: 'out', text: 'hola, en que te ayudo?', at: 2 }),
      chatMsg({ id: 'm3', direction: 'in', text: 'cuanto cuesta?', at: 3 })
    ];

    expect(buildMessages(history)).toEqual([
      { role: 'user', content: 'hola' },
      { role: 'assistant', content: 'hola, en que te ayudo?' },
      { role: 'user', content: 'cuanto cuesta?' }
    ]);
  });

  it('omite textos vacíos', () => {
    const history: ChatMessageDto[] = [
      chatMsg({ id: 'm1', direction: 'in', text: '', at: 1 }),
      chatMsg({ id: 'm2', direction: 'in', text: '   ', at: 2 }),
      chatMsg({ id: 'm3', direction: 'in', text: 'hola', at: 3 })
    ];

    expect(buildMessages(history)).toEqual([{ role: 'user', content: 'hola' }]);
  });
});

describe('createAiResponder / aiReply', () => {
  it('engine fake devuelve ok:true con reply/handoff/lead', async () => {
    const engine: AiEngine = vi.fn().mockResolvedValue({
      reply: 'te ayudo con eso',
      handoff: false,
      handoffReason: '',
      lead: 'warm'
    });
    const aiReply = createAiResponder({ systemPrompt: 'sistema', engine });

    const result = await aiReply([chatMsg({ text: 'hola' })]);

    expect(result).toEqual({
      ok: true,
      reply: 'te ayudo con eso',
      handoff: false,
      handoffReason: '',
      lead: 'warm'
    });
    expect(engine).toHaveBeenCalledWith({
      system: 'sistema',
      messages: [{ role: 'user', content: 'hola' }]
    });
  });

  it('historial vacío: ok:false sin llamar al engine', async () => {
    const engine: AiEngine = vi.fn();
    const aiReply = createAiResponder({ systemPrompt: 'sistema', engine });

    const result = await aiReply([]);

    expect(result).toEqual({ ok: false, error: expect.any(String) });
    expect(engine).not.toHaveBeenCalled();
  });

  it('historial con solo mensajes vacíos: ok:false sin llamar al engine', async () => {
    const engine: AiEngine = vi.fn();
    const aiReply = createAiResponder({ systemPrompt: 'sistema', engine });

    const result = await aiReply([chatMsg({ text: '' }), chatMsg({ text: '   ' })]);

    expect(result).toEqual({ ok: false, error: expect.any(String) });
    expect(engine).not.toHaveBeenCalled();
  });

  it('engine que lanza: ok:false con el mensaje del error', async () => {
    const engine: AiEngine = vi.fn().mockRejectedValue(new Error('openai caído'));
    const aiReply = createAiResponder({ systemPrompt: 'sistema', engine });

    const result = await aiReply([chatMsg({ text: 'hola' })]);

    expect(result).toEqual({ ok: false, error: 'openai caído' });
  });

  it('handoff/lead ausentes en la salida: default false/unknown', async () => {
    const engine: AiEngine = vi
      .fn()
      .mockResolvedValue({ reply: 'ok' } as unknown as Awaited<ReturnType<AiEngine>>);
    const aiReply = createAiResponder({ systemPrompt: 'sistema', engine });

    const result = await aiReply([chatMsg({ text: 'hola' })]);

    expect(result).toEqual({
      ok: true,
      reply: 'ok',
      handoff: false,
      handoffReason: '',
      lead: 'unknown'
    });
  });
});
