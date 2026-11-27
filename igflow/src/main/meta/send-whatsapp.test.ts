import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendWhatsAppText } from './send-whatsapp';

const OPTS = {
  waGraphBaseUrl: 'https://graph.facebook.com/v23.0',
  accessToken: 'test-token',
  phoneNumberId: 'pn-123'
};

afterEach(() => vi.unstubAllGlobals());

describe('sendWhatsAppText', () => {
  it('hace POST a {base}/{phoneNumberId}/messages con body WA y bearer', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ messages: [{ id: 'wamid.sent' }] }), { status: 200 })
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendWhatsAppText(OPTS, '56922222222', 'hola!');

    expect(result).toEqual({ ok: true, messageId: 'wamid.sent' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://graph.facebook.com/v23.0/pn-123/messages',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-token'
        }),
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: '56922222222',
          type: 'text',
          text: { body: 'hola!' }
        })
      })
    );
  });

  it('devuelve messageId de messages[0].id', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ messages: [{ id: 'wamid.abc' }] }), { status: 200 })
        )
    );
    const result = await sendWhatsAppText(OPTS, '56922222222', 'hola!');
    expect(result).toEqual({ ok: true, messageId: 'wamid.abc' });
  });

  it('respuesta 200 sin messages: ok:true con messageId null', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))
    );
    const result = await sendWhatsAppText(OPTS, '56922222222', 'hola!');
    expect(result).toEqual({ ok: true, messageId: null });
  });

  it('devuelve ok:false con el error de la API si responde != 2xx', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'Invalid OAuth token' } }), {
          status: 401
        })
      )
    );
    const result = await sendWhatsAppText(OPTS, '56922222222', 'hola!');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('Invalid OAuth token');
  });

  it('devuelve ok:false si fetch lanza (red caída)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNRESET')));
    const result = await sendWhatsAppText(OPTS, '56922222222', 'hola!');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('ECONNRESET');
  });
});
