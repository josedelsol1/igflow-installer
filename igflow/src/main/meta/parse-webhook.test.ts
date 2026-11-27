// src/lib/meta/parse-webhook.test.ts
import { describe, expect, it } from 'vitest';
import { parseWebhookPayload } from './parse-webhook';

const messagingEntry = (message: Record<string, unknown>) => ({
  object: 'instagram',
  entry: [
    {
      id: '17841400000000000',
      time: 1720000000,
      messaging: [
        {
          sender: { id: '1111' },
          recipient: { id: '2222' },
          timestamp: 1720000000000,
          message
        }
      ]
    }
  ]
});

describe('parseWebhookPayload', () => {
  it('normaliza un mensaje de texto entrante', () => {
    const events = parseWebhookPayload(messagingEntry({ mid: 'mid.abc', text: 'hola' }));
    expect(events).toEqual([
      {
        type: 'message',
        channel: 'instagram',
        igAccountId: '17841400000000000',
        senderId: '1111',
        recipientId: '2222',
        messageId: 'mid.abc',
        text: 'hola',
        isEcho: false,
        timestamp: 1720000000000,
        replyToStoryId: null
      }
    ]);
  });

  it('marca los echoes (mensajes enviados por la propia cuenta)', () => {
    const events = parseWebhookPayload(
      messagingEntry({ mid: 'mid.echo', text: 'respuesta', is_echo: true })
    );
    expect(events[0]).toMatchObject({ type: 'message', isEcho: true });
  });

  it('mensaje sin texto (ej: solo adjunto) produce text null', () => {
    const events = parseWebhookPayload(messagingEntry({ mid: 'mid.img' }));
    expect(events[0]).toMatchObject({ type: 'message', text: null });
  });

  it('entradas que no traen messaging ni changes quedan como unknown', () => {
    const events = parseWebhookPayload({
      object: 'instagram',
      entry: [{ id: '17841400000000000', time: 1 }]
    });
    expect(events).toEqual([{ type: 'unknown', igAccountId: '17841400000000000' }]);
  });

  it('payload sin entry devuelve lista vacía', () => {
    expect(parseWebhookPayload({ object: 'instagram' })).toEqual([]);
  });

  it('detecta respuesta a story', () => {
    const events = parseWebhookPayload(
      messagingEntry({
        mid: 'mid.story',
        text: 'me encantó',
        reply_to: { story: { id: 'story-7', url: 'https://...' } }
      })
    );
    expect(events[0]).toMatchObject({ type: 'message', replyToStoryId: 'story-7' });
  });

  it('normaliza un comentario', () => {
    const events = parseWebhookPayload({
      object: 'instagram',
      entry: [
        {
          id: '178414',
          time: 1720000000,
          changes: [
            {
              field: 'comments',
              value: {
                id: 'c-1',
                from: { id: '9999', username: 'cliente_x' },
                text: 'QUIERO',
                media: { id: 'media-1', media_product_type: 'FEED' }
              }
            }
          ]
        }
      ]
    });
    expect(events).toEqual([
      {
        type: 'comment',
        igAccountId: '178414',
        commentId: 'c-1',
        mediaId: 'media-1',
        fromId: '9999',
        fromUsername: 'cliente_x',
        text: 'QUIERO',
        timestamp: 1720000000000
      }
    ]);
  });

  it('change que no es de comentarios queda como unknown', () => {
    const events = parseWebhookPayload({
      object: 'instagram',
      entry: [
        {
          id: '178414',
          time: 1720000000,
          changes: [{ field: 'story_insights', value: {} }]
        }
      ]
    });
    expect(events).toEqual([{ type: 'unknown', igAccountId: '178414' }]);
  });

  it('comentario con campos faltantes usa string vacío', () => {
    const events = parseWebhookPayload({
      object: 'instagram',
      entry: [
        {
          id: '178414',
          time: 1720000000,
          changes: [{ field: 'comments', value: { id: 'c-2' } }]
        }
      ]
    });
    expect(events).toEqual([
      {
        type: 'comment',
        igAccountId: '178414',
        commentId: 'c-2',
        mediaId: '',
        fromId: '',
        fromUsername: '',
        text: '',
        timestamp: 1720000000000
      }
    ]);
  });
});
