// src/main/meta/parse-whatsapp.test.ts
import { describe, expect, it } from 'vitest';
import { parseWhatsAppPayload } from './parse-whatsapp';

const basePayload = (overrides: {
  messages?: unknown[];
  statuses?: unknown[];
  contacts?: unknown[];
}) => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      id: 'waba-999',
      changes: [
        {
          field: overrides.statuses ? 'messages' : 'messages',
          value: {
            messaging_product: 'whatsapp',
            metadata: { display_phone_number: '56911111111', phone_number_id: 'pn-123' },
            contacts: overrides.contacts,
            messages: overrides.messages,
            statuses: overrides.statuses
          }
        }
      ]
    }
  ]
});

describe('parseWhatsAppPayload', () => {
  it('normaliza un mensaje de texto entrante con channel whatsapp e igAccountId = phone_number_id', () => {
    const events = parseWhatsAppPayload(
      basePayload({
        contacts: [{ profile: { name: 'Cliente X' }, wa_id: '56922222222' }],
        messages: [
          {
            from: '56922222222',
            id: 'wamid.abc',
            timestamp: '1720000000',
            type: 'text',
            text: { body: 'hola' }
          }
        ]
      })
    );
    expect(events).toEqual([
      {
        type: 'message',
        channel: 'whatsapp',
        igAccountId: 'pn-123',
        senderId: '56922222222',
        recipientId: 'pn-123',
        messageId: 'wamid.abc',
        text: 'hola',
        isEcho: false,
        timestamp: 1720000000000,
        replyToStoryId: null,
        senderName: 'Cliente X'
      }
    ]);
  });

  it('el id de ruteo es phone_number_id, NO entry.id (WABA id)', () => {
    const events = parseWhatsAppPayload(
      basePayload({
        messages: [
          { from: '5691', id: 'wamid.x', timestamp: '1', type: 'text', text: { body: 'hi' } }
        ]
      })
    );
    expect((events[0] as { igAccountId: string }).igAccountId).toBe('pn-123');
    expect((events[0] as { igAccountId: string }).igAccountId).not.toBe('waba-999');
  });

  it('mensaje sin text (ej: imagen) produce text null', () => {
    const events = parseWhatsAppPayload(
      basePayload({
        messages: [{ from: '5691', id: 'wamid.img', timestamp: '1720000000', type: 'image' }]
      })
    );
    expect(events[0]).toMatchObject({ type: 'message', text: null });
  });

  it('mensaje sin contact matcheado no trae senderName', () => {
    const events = parseWhatsAppPayload(
      basePayload({
        messages: [
          {
            from: '5691',
            id: 'wamid.nm',
            timestamp: '1720000000',
            type: 'text',
            text: { body: 'hola' }
          }
        ]
      })
    );
    expect(events[0]).not.toHaveProperty('senderName');
  });

  it('dos mensajes en un value producen dos eventos', () => {
    const events = parseWhatsAppPayload(
      basePayload({
        messages: [
          {
            from: '5691',
            id: 'wamid.1',
            timestamp: '1720000000',
            type: 'text',
            text: { body: 'uno' }
          },
          {
            from: '5692',
            id: 'wamid.2',
            timestamp: '1720000001',
            type: 'text',
            text: { body: 'dos' }
          }
        ]
      })
    );
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ messageId: 'wamid.1', text: 'uno' });
    expect(events[1]).toMatchObject({ messageId: 'wamid.2', text: 'dos' });
  });

  it('payload de statuses (entregas/lecturas) produce evento unknown', () => {
    const events = parseWhatsAppPayload(
      basePayload({
        statuses: [{ id: 'wamid.1', status: 'delivered' }]
      })
    );
    expect(events).toEqual([{ type: 'unknown', igAccountId: 'pn-123' }]);
  });

  it('payload sin entry devuelve lista vacía', () => {
    expect(parseWhatsAppPayload({ object: 'whatsapp_business_account' })).toEqual([]);
  });

  it('change con field distinto de messages queda como unknown', () => {
    const events = parseWhatsAppPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba-999',
          changes: [{ field: 'account_alerts', value: {} }]
        }
      ]
    });
    expect(events).toEqual([{ type: 'unknown', igAccountId: 'waba-999' }]);
  });
});
