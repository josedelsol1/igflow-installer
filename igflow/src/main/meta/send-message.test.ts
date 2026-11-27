import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendTextMessage } from './send-message';

const OPTS = { graphBaseUrl: 'https://graph.instagram.com/v23.0', accessToken: 'test-token' };

afterEach(() => vi.unstubAllGlobals());

describe('sendTextMessage', () => {
  it('hace POST a /me/messages con recipient, texto y bearer token', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ message_id: 'mid.sent' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendTextMessage(OPTS, { id: '1111' }, 'hola!');

    expect(result).toEqual({ ok: true, messageId: 'mid.sent' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://graph.instagram.com/v23.0/me/messages',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-token'
        }),
        body: JSON.stringify({ recipient: { id: '1111' }, message: { text: 'hola!' } })
      })
    );
  });

  it('respuesta 200 sin message_id: ok:true con messageId null', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))
    );
    const result = await sendTextMessage(OPTS, { id: '1111' }, 'hola!');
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
    const result = await sendTextMessage(OPTS, { id: '1111' }, 'hola!');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('Invalid OAuth token');
  });

  it('devuelve ok:false si fetch lanza (red caída)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNRESET')));
    const result = await sendTextMessage(OPTS, { id: '1111' }, 'hola!');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('ECONNRESET');
  });

  it('private reply: body con recipient.comment_id', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ message_id: 'mid.sent' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendTextMessage(OPTS, { comment_id: 'c-1' }, 'gracias!');

    expect(result).toEqual({ ok: true, messageId: 'mid.sent' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://graph.instagram.com/v23.0/me/messages',
      expect.objectContaining({
        body: JSON.stringify({ recipient: { comment_id: 'c-1' }, message: { text: 'gracias!' } })
      })
    );
  });
});
