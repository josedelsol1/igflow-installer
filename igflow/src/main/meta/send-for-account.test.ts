import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendForAccount } from './send-for-account';
import { DEFAULT_CONFIG, type IgAccount } from '../config/config-store';

afterEach(() => vi.unstubAllGlobals());

const igAccount: IgAccount = {
  igAccountId: '178414',
  name: 'IG',
  accessToken: 'ig-token',
  systemPrompt: ''
};

const waAccount: IgAccount = {
  igAccountId: 'pn-123',
  name: 'WA',
  accessToken: 'wa-token',
  systemPrompt: '',
  channel: 'whatsapp'
};

const config = DEFAULT_CONFIG;

describe('sendForAccount', () => {
  it('cuenta inexistente: ok:false "no configurada"', async () => {
    const result = await sendForAccount([], config, 'nope', { id: '1' }, 'hola');
    expect(result).toEqual({ ok: false, error: 'Cuenta nope no configurada' });
  });

  it('cuenta WA + recipient {id}: llama sendWhatsAppText con phoneNumberId y base WA', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }] }), { status: 200 })
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendForAccount(
      [waAccount],
      config,
      'pn-123',
      { id: '56922222222' },
      'hola!'
    );

    expect(result).toEqual({ ok: true, messageId: 'wamid.1' });
    expect(fetchMock).toHaveBeenCalledWith(
      `${config.waGraphBaseUrl}/pn-123/messages`,
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer wa-token' }),
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: '56922222222',
          type: 'text',
          text: { body: 'hola!' }
        })
      })
    );
  });

  it('cuenta WA + recipient {comment_id}: ok:false "no soportado"', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = await sendForAccount(
      [waAccount],
      config,
      'pn-123',
      { comment_id: 'c-1' },
      'hola'
    );
    expect(result).toEqual({ ok: false, error: 'private reply no soportado en WhatsApp' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cuenta sin channel (Instagram): llama sendTextMessage con metaGraphBaseUrl', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ message_id: 'mid.1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendForAccount([igAccount], config, '178414', { id: '1111' }, 'hola!');

    expect(result).toEqual({ ok: true, messageId: 'mid.1' });
    expect(fetchMock).toHaveBeenCalledWith(
      `${config.metaGraphBaseUrl}/me/messages`,
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer ig-token' }),
        body: JSON.stringify({ recipient: { id: '1111' }, message: { text: 'hola!' } })
      })
    );
  });

  it('cuenta con channel "instagram" explícito: llama sendTextMessage con metaGraphBaseUrl', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ message_id: 'mid.2' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendForAccount(
      [{ ...igAccount, channel: 'instagram' }],
      config,
      '178414',
      { id: '1111' },
      'hola!'
    );

    expect(result).toEqual({ ok: true, messageId: 'mid.2' });
    expect(fetchMock).toHaveBeenCalledWith(
      `${config.metaGraphBaseUrl}/me/messages`,
      expect.anything()
    );
  });
});
